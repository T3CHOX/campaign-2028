import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const county = (fips, state, voters, x) => ({
    fips, s: state, n: fips, regVoters: voters, x, t: 'Suburban/Mixed', originalV: {D: 60, R: 40}
});
const host = county('55079', 'WI', 850000, 0);
const adjacent = county('55133', 'WI', 50000, 30);
const far = county('55089', 'WI', 30000, 48);
const otherState = county('17031', 'IL', 1600000, 20);
const counties = Object.fromEntries([host, adjacent, far, otherState].map(c => [c.fips, c]));
const gameData = {funds: 100, energy: 10, currentDate: new Date('2028-07-04T12:00:00Z'),
    candidate: {id:'player'}, selectedParty:'D'};
const context = vm.createContext({gameData, STATES:{WI:{}, IL:{}}, Utils:{getDisplayTier:t=>t, addLog(){}},
    Counties:{countyData:counties, normalizeFips:String, hasRallyDistanceRatios:()=>true,
        getMilesPerPixelRatio:()=>1, getCountyCentroid:id=>counties[id],
        getPixelDistance:(a,b)=>Math.abs(a.x-b.x)}});
for (const file of ['countyBorders','groundOps']) {
    vm.runInContext(fs.readFileSync(new URL('../js/'+file+'.js',import.meta.url),'utf8'),context);
}
const ground = context.GroundOps;
ground.initGroundOps();
// Even a bordering county with a nearby centroid must stay outside the turf
// when it is in another state.
context.COUNTY_BORDERS[host.fips].push(otherState.fips);
assert.equal(ground.officeTerms(host).capacity,6);
assert.equal(ground.officeTerms(adjacent).capacity,1);
const summer = ground.officeTerms(host);
gameData.currentDate = new Date('2028-10-04T12:00:00Z');
const october = ground.officeTerms(host);
assert.ok(october.cost > summer.cost && october.rent > summer.rent);
assert.ok(october.staffMultiplier > summer.staffMultiplier && october.efficiency < summer.efficiency);
gameData.currentDate = new Date('2028-07-04T12:00:00Z');
host.originalV.D = 75;
assert.ok(ground.openFieldOffice('WI', host.fips));
const node = ground.localOffices(host.fips)[0], ops=gameData.groundOps;
assert.equal(node.volunteerRate, 3);
assert.deepEqual(Object.keys(node.neighbors),[adjacent.fips]);
const initial = ops.coverage[host.fips].reach;
ground.recordOfficeRally([node]);
assert.equal(ops.coverage[host.fips].persuasion,2*initial);
for(const [week,expected] of [[0,.1],[1,.4],[2,.65],[3,1]]) {
    gameData.currentDate=new Date(Date.UTC(2028,6,4+week*7,12));
    ground.processOfficeWeek();
    assert.equal(ground.maturity(node,ground.officeWeek()),expected);
    const funds=gameData.funds;
    ground.processOfficeWeek();
    assert.equal(gameData.funds,funds);
    // Compare total office output before scaling by the size of each electorate.
    const hostOutput = ops.coverage[host.fips].reach * ground.officeTerms(host).capacity;
    const neighborOutput = ops.coverage[adjacent.fips].reach * ground.officeTerms(adjacent).capacity;
    assert.ok(neighborOutput < hostOutput);
    assert.ok(Math.abs(neighborOutput / hostOutput - node.neighbors[adjacent.fips]) < 1e-10);
    const pulse = week < 2 ? 2 : 1;
    assert.equal(ops.coverage[host.fips].persuasion, pulse * ops.coverage[host.fips].reach);
    assert.equal(ops.coverage[far.fips],undefined);
    assert.equal(ops.coverage[otherState.fips],undefined);
}
assert.ok(ground.closeFieldOffice(node));
const funds=gameData.funds;
for(const [offset,expected] of [[0,.5],[1,.25],[2,0]]) {
    gameData.currentDate=new Date(Date.UTC(2028,6,25+offset*7,12));
    ground.processOfficeWeek();
    assert.equal(ground.maturity(node,ground.officeWeek()),expected);
    assert.equal(gameData.funds,funds);
}
assert.equal(ops.nodes.length,0);

gameData.currentDate = new Date('2028-09-01T12:00:00Z');
gameData.electionDay = new Date('2028-11-07T12:00:00Z');
context.MichiganModel = {isRegistrationOpen: () => true};
assert.ok(ground.openFieldOffice('WI', host.fips, null, 2));
const standard = ground.localOffices(host.fips)[0];
assert.equal(standard.tier, 2);
const balanced = ops.coverage[host.fips];
ground.setDirectives(host, {focus:'persuasion'});
assert.ok(ops.coverage[host.fips].persuasion > balanced.persuasion);
assert.ok(ops.coverage[host.fips].turnout < balanced.turnout);
ground.setDirectives(host, {focus:'registration'});
assert.ok(ops.coverage[host.fips].registration > balanced.registration);
context.MichiganModel.isRegistrationOpen = () => false;
assert.equal(ground.directives(host).focus, 'balanced');
assert.equal(ground.directives(host).late, false);

gameData.currentDate = new Date('2028-10-12T12:00:00Z');
assert.ok(ground.upgradeOffice(standard));
assert.equal(standard.tier, 3);
assert.equal(ground.maturity(standard, ground.officeWeek()), 0.85);
assert.equal(ground.maturity(standard, ground.officeWeek() + 1), 1);
ground.setDirectives(host, {focus:'gotv', surge:true});
assert.ok(ops.coverage[host.fips].cure > 0);
const beforeSurge = gameData.funds;
const previousBank = ops.bankedTurnout[host.fips];
const previousContacts = ops.contactHistory.WI.cumulativeContacts;
ground.processOfficeWeek();
assert.ok(Math.abs(beforeSurge - gameData.funds - standard.rent * 1.65) < 1e-10);
assert.ok(ops.bankedTurnout[host.fips] > previousBank);
assert.ok(ops.contactHistory.WI.cumulativeContacts - previousContacts >= 1800);
console.log('PASS field offices, tiers, spillover, closure, tactical focus, registration lock, turnout banking and surge');

