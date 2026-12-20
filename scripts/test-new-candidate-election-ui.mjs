import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const context=vm.createContext({console,Map,Set,Date,Math,JSON,Number,String,Object,Array,Promise,performance,assert,URL,setTimeout:()=>0,clearTimeout:()=>{},setInterval:()=>0,clearInterval:()=>{}});
context.window=context; context.window.addEventListener=()=>{};
const tooltip={style:{},innerHTML:''}; const paths={};
context.document={addEventListener(){},getElementById(id){return id==='map-tooltip'?tooltip:null;},querySelector(selector){return paths[selector]||null;},querySelectorAll(){return [];}};
context.XMLHttpRequest=class {open(m,u){this.url=u;}send(){this.readyState=4;try{this.responseText=fs.readFileSync(path.join(root,this.url),'utf8');this.status=200;}catch{this.status=404;}this.onreadystatechange?.();}};
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="(js\/[^"?]+)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
for(const file of scripts){const source=fs.readFileSync(path.join(root,file),'utf8');new vm.Script(source,{filename:file});if(!file.endsWith('overhaulUI.js')&&!file.endsWith('tutorial.js'))vm.runInContext(source,context,{filename:file});}
context.testPaths=paths;context.testTooltip=tooltip;
vm.runInContext(`
const ids=['el_sayed','rob_sand','scott_colom','david_crowley','van_hollen','hakeem_jeffries','jamie_davis','dan_osborn','mary_peltola','angie_nixon','byron_donalds','chris_christie'];
assert.equal(new Set(CANDIDATES.map(c=>c.id)).size,CANDIDATES.length);
ids.forEach(id=>{
  let c=CANDIDATES.find(x=>x.id===id);assert.ok(c,id);assert.ok(c.name&&c.desc.length>180&&c.img&&FACTIONS[c.factionId],id);
  assert.equal(Object.keys(CANDIDATE_POSITIONS[id]).length,20,id);
  Object.values(CANDIDATE_POSITIONS[id]).forEach(x=>assert.ok(x>=-10&&x<=10,id));
  Object.keys(c.groupEffects).forEach(g=>assert.ok(INTEREST_GROUPS[g],id+': '+g));
  let copy=JSON.parse(JSON.stringify(c));IssueModel.initialize(copy);assert.equal(Object.keys(copy.stances).length,CORE_ISSUES.length,id);
  assert.ok(Screens._buildCandidateTile(c,'#fff',false).includes(c.name),id);
});
assert.equal(CANDIDATES.find(c=>c.id==='dan_osborn').party,'I');
assert.equal(CANDIDATES.find(c=>c.id==='mary_peltola').homeState,'AK');
var colom=CANDIDATES.find(c=>c.id==='scott_colom'),nixon=CANDIDATES.find(c=>c.id==='angie_nixon');
assert.ok(Counties.getCandidateRegionalTurnoutBonus(colom,{s:'MS',ig:{black:80}})>Counties.getCandidateRegionalTurnoutBonus(colom,{s:'MS',ig:{black:10}}));
assert.equal(Counties.getCandidateRegionalTurnoutBonus(colom,{s:'WI',ig:{black:80}}),0);
initGameData();gameData.selectedParty='R';gameData.candidate=CANDIDATES.find(c=>c.id==='byron_donalds');gameData.demTicket={pres:colom};gameData.repTicket={pres:gameData.candidate};gameData.thirdTickets={};
let multiplier=Counties.getPartyTurnoutMultipliers({s:'MS',ig:{black:80},turnout:{player:1,demOpponent:1,repOpponent:1,thirdParty:0.7}});assert.ok(multiplier.D>1);assert.equal(multiplier.R,1);
// Exercise the existing voter-registration engine with identical counties.
var ms={fips:'28001',s:'MS',p:1000000,ig:{black:80},demographics:{cvap:900000},partisanship:{regVoters:100000,regDem:50000,regRep:30000,regUnaff:20000,regDemPct:.5,regRepPct:.3,regUnaffPct:.2,partisanIndexDem:.5,partisanIndexRep:.5}};
var wi=JSON.parse(JSON.stringify(ms));wi.fips='55001';wi.s='WI';Counties.countyData={'28001':ms,'55001':wi};
MichiganModel.isRegistrationOpen=function(code){return code==='MS'||code==='WI';};MichiganModel.getGroundOpsStrength=function(){return 0;};MichiganModel.getCountyPartisanship=function(c){return c.partisanship;};MichiganModel.evaluateCountyTrueState=function(){return {candEnthusiasm:{D:.5,R:.5}};};Utils.getActiveCandidates=function(){return [{party:'D',cand:colom},{party:'R',cand:gameData.candidate}];};Utils.addLog=function(){};
MichiganModel.processWeeklyVoterRegistration();assert.ok(ms.partisanship.newVotersDem>wi.partisanship.newVotersDem);assert.ok(ms.regVoters<=900000*.95);
// Both zero-reporting states, then leader/called tooltips, across state and county maps.
let state={name:'Wisconsin',reportedPct:0,reportedVotes:{D:0,R:0},pollsClosed:false};gameData.states={WI:state};Election.time=18;Election.statePollCloseTimes={WI:20};Election.mapMode='leader';Election.isShiftMapMode=function(){return false;};Election.stateSvgMap={WI:{style:{}}};
Election.colorElectionMap();assert.equal(Election.stateSvgMap.WI.style.fill,'#25282d');Election.showMapTooltip({clientX:0,clientY:0},'WI');assert.ok(testTooltip.innerHTML.includes('Polls Not Yet Closed'));
Election.time=20;Election.colorElectionMap();assert.equal(Election.stateSvgMap.WI.style.fill,'#555b63');Election.showMapTooltip({clientX:0,clientY:0},'WI');assert.ok(testTooltip.innerHTML.includes('Awaiting Results'));
let county={n:'Test County',pollsClosed:false,reportedPct:0,reportedVotes:{D:0,R:0}};Counties.countyData={'55001':county};let path={style:{}};Election.colorCountyPath(path,'55001','WI');assert.equal(path.style.fill,'#25282d');Election.showCountyMapTooltip({clientX:0,clientY:0},'55001');assert.ok(testTooltip.innerHTML.includes('Polls Not Yet Closed'));
county.pollsClosed=true;Election.colorCountyPath(path,'55001','WI');assert.equal(path.style.fill,'#555b63');Election.showCountyMapTooltip({clientX:0,clientY:0},'55001');assert.ok(testTooltip.innerHTML.includes('Awaiting Results'));
state.reportedPct=50;state.reportedVotes={D:55,R:45};Election.showMapTooltip({clientX:0,clientY:0},'WI');assert.ok(testTooltip.innerHTML.includes('Colom'));assert.ok(testTooltip.innerHTML.includes(Election.getPartyColor('D')));
county.reportedPct=50;county.reportedVotes={D:45,R:55};Election.showCountyMapTooltip({clientX:0,clientY:0},'55001');assert.ok(testTooltip.innerHTML.includes('Donalds'));assert.ok(testTooltip.innerHTML.includes(Election.getPartyColor('R')));
// State and county projection badges name the actual candidate, including a third-party ticket.
var container={classList:{remove:function(){}},querySelector:function(){return null;},innerHTML:''};
document.getElementById=function(id){return id==='election-state-info'?container:(id==='map-tooltip'?testTooltip:null);};
var lastStatus=null;Utils.buildElectionRankedListHTML=function(v,p,e,status){lastStatus=status;return '';};
Election.buildHistoricalComparisonPanel=function(){return '';};Election.buildCountyDistrictBoxes=function(){return '';};Election.highlightSelectedCounty=function(){};Election.stateCallAllocations={};
state.called=true;state.calledFor='D';state.ev=10;Election.selectState('WI',true);assert.ok(lastStatus.text.includes('Scott Colom'));assert.equal(lastStatus.cssClass,'called-dem');
county.called=true;county.calledFor='R';county.s='WI';county.p=1000;Election.showCountyDetail('55001',true);assert.ok(lastStatus.text.includes('Byron Donalds'));assert.equal(lastStatus.cssClass,'called-rep');
gameData.thirdTickets={I:{pres:CANDIDATES.find(c=>c.id==='dan_osborn')}};assert.equal(Election.getCandidateNameForParty('I'),'Dan Osborn');
console.log('PASS candidate profiles, local mobilization, registration, map states and projection badges');
`,context);
