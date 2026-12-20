import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const context = vm.createContext({
  console, Map, Set, Date, Math, JSON, Number, String, Object, Array, Promise, performance, assert, URL,
  setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {}
});
context.window = context;
context.window.addEventListener = () => {};
context.document = {
  addEventListener() {},
  getElementById() { return { value: '', innerHTML: '', style: {}, classList: { add() {}, remove() {} } }; },
  querySelector() { return null; },
  querySelectorAll() { return []; }
};
context.localStorage = {
  _data: {},
  getItem(k) { return this._data[k] || null; },
  setItem(k, v) { this._data[k] = String(v); },
  removeItem(k) { delete this._data[k]; }
};

const mocks = [
  'Electorate', 'Counties', 'Persuasion', 'Campaign', 'Polling', 'PolicyManager',
  'Debates', 'Scandals', 'OppoResearchUI', 'GroundOps', 'MichiganModel', 'app',
  'PrimaryUI', 'SimulationState', 'PrimaryIntegration', 'shiftGroupSupport', 'addCampaignGroupMomentum'
];
for (const m of mocks) {
  context[m] = {};
}
context.gameData = { states: {}, counties: {}, currentWeek: 1 };

context.XMLHttpRequest = class {
  open(method, url) { this.url = url; }
  send() {
    this.readyState = 4;
    try {
      this.responseText = fs.readFileSync(path.join(root, this.url), 'utf8');
      this.status = 200;
    } catch {
      this.status = 404;
    }
    this.onreadystatechange?.();
  }
};

const scriptOrder = [
  'js/config.js',
  'js/utils.js',
  'js/candidates.js',
  'js/factions.js',
  'js/issues.js',
  'js/issueCatalog.js',
  'js/countyEconomicData.js',
  'js/countyFactionsData.js',
  'js/primaryRules.js',
  'js/endorsements.js',
  'js/endorsers.js',
  'js/campaignAdsEngine.js',
  'js/newspaper.js',
  'js/primaryCampaign.js',
  'js/polling.js',
  'js/primaryNative.js'
];

for (const rel of scriptOrder) {
  const full = path.join(root, rel);
  const src = fs.readFileSync(full, 'utf8');
  vm.runInContext(src, context, { filename: rel });
  console.log(`Loaded ${rel}`);
}

vm.runInContext(`
const d = {id:'harris',party:'D',status:'active',awareness:0.7,color:'#58a6ff',candidate:{id:'harris',name:'Kamala Harris',party:'D',issuePositions:{abortion:-6,labor:-3}},endorsements:[]};
const other = {id:'other',party:'D',status:'active',awareness:0.5,color:'#ffa500',candidate:{id:'other',name:'Other Candidate',party:'D',issuePositions:{abortion:-3,labor:-3}},endorsements:[]};
const r = {id:'vance',party:'R',status:'active',awareness:0.7,color:'#f00',candidate:{id:'vance',name:'JD Vance',party:'R',issuePositions:{abortion:6,labor:3}},endorsements:[]};
gameData.primary={phase:'primary',nativeCampaign:true,playerId:'harris',playerParty:'D',seed:123,week:0,revision:0,date:'2027-09-06',actors:{harris:d,other:other,vance:r},parties:{D:{roster:['harris','other'],nomineeId:'harris',delegates:{},totalDelegates:100,majority:51},R:{roster:['vance'],nomineeId:'vance',delegates:{},totalDelegates:100,majority:51}},endorserSupport:{},endorserAssignments:{},logs:[],history:[],contests:[]};
Counties.normalizeFips=function(x){return String(x).padStart(5,'0');};
Counties.countyData={'19001':{fips:'19001',s:'IA',originalV:{D:45,R:55},regVoters:100,turnoutBase:0.6},'19003':{fips:'19003',s:'IA',originalV:{D:60,R:40},regVoters:300,turnoutBase:0.6}};
const countyA=PrimaryNative.getCountyGeneralPreview(Counties.countyData['19001']);
const countyB=PrimaryNative.getCountyGeneralPreview(Counties.countyData['19003']);
const stateResult=PrimaryNative.getStateGeneralPreview('IA');
assert.ok(Math.abs(stateResult.pctD-(countyA.pctD+3*countyB.pctD)/4)<0.0001,'state must aggregate county estimates');
assert.ok(Math.abs(countyA.pctD+countyA.pctR+countyA.undPct-100)<0.0001,'head-to-head shares sum to 100');
assert.ok(Math.abs(stateResult.margin)<30,'normal baseline must not become an extreme margin');
gameData.currentDate=new Date(2027,8,6,12);gameData.pollingHistory={IA:[{party:'D',date:'Sep 2, 2027'},{party:'R',date:'Sep 4, 2027'},{party:'D',date:'Sep 9, 2027'}],USA:[]};
assert.equal(Polling.lastPolledLabel('19001','D'),'State last polled on 9/2','county uses last released state poll of correct party');
assert.equal(Polling.lastPolledLabel('USA','D'),'No polls yet');
const pp={id:'n_planned_parenthood',name:'Planned Parenthood Action Fund',type:'organization',threshold:60,baseLean:{D:80,R:-100}};
Endorsers.db.national=[pp];Endorsers.db.states={};Endorsers.rallyCredits={};Utils.addLog=function(){};
assert.equal(PrimaryNative.endorserEligible(pp,d),true);assert.equal(PrimaryNative.endorserEligible(pp,r),false);
PrimaryNative.courtNativeEndorser(pp,other,'National',27);
PrimaryNative.courtNativeEndorser(pp,d,'National',30);
assert.equal(gameData.primary.endorserAssignments[pp.id],undefined,'threshold alone is not enough without a lead');
PrimaryNative.courtNativeEndorser(pp,d,'National',15);
assert.equal(gameData.primary.endorserAssignments[pp.id],'harris','threshold and lead grant endorsement');
d.candidate.issuePositions.abortion=6;
PrimaryNative.reviewEndorsers();
assert.equal(gameData.primary.endorserAssignments[pp.id],undefined,'incompatible switch withdraws endorsement');
assert.equal(d.endorsements.length,0,'withdrawn effect removed');
console.log('PASS primary preview aggregation, normalized shares, endorsement threshold and policy withdrawal');
`,context);
