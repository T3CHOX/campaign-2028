import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const context=vm.createContext({console,Map,Set,Date,Math,JSON,Number,String,Object,Array,Promise,performance,assert,URL,setTimeout:()=>0,clearTimeout:()=>{},setInterval:()=>0,clearInterval:()=>{}});
context.window=context;
context.window.addEventListener=()=>{};
context.document={addEventListener(){},getElementById(){return null;},querySelector(){return null;},querySelectorAll(){return [];}};
context.XMLHttpRequest=class {open(method,url){this.url=url;}send(){this.readyState=4;try{this.responseText=fs.readFileSync(path.join(root,this.url),'utf8');this.status=200;}catch{this.status=404;}this.onreadystatechange?.();}};
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="(js\/[^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]);
for(const file of scripts){const source=fs.readFileSync(path.join(root,file),'utf8');new vm.Script(source,{filename:file});if(!file.endsWith('overhaulUI.js') && !file.endsWith('tutorial.js'))vm.runInContext(source,context,{filename:file});}
context.contextBaselineText=fs.readFileSync(path.join(root,'counties/county_turnout_baselines.json'),'utf8');
context.payload=JSON.parse(fs.readFileSync(path.join(root,'counties/demographics.v2.json')));
vm.runInContext(`
function verify(name,fn){fn();console.log('PASS '+name);}
function close(a,b,tolerance=1e-7){assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b);}
initGameData();
Utils.showToast=function(){};Utils.addLog=function(){};
Campaign.updateHUD=function(){};Campaign.colorMap=function(){};Campaign.renderMap=function(){};
var catalog=Array.isArray(CANDIDATES)?CANDIDATES:Object.values(CANDIDATES).flat();
function pick(p,n=0){var list=catalog.filter(c=>c.party===p);assert.ok(list.length>n,p);return JSON.parse(JSON.stringify(list[n]));}
gameData.selectedParty='D';gameData.candidate=pick('D');gameData.vp=pick('D',1);gameData.demTicket={pres:JSON.parse(JSON.stringify(gameData.candidate)),vp:gameData.vp};gameData.repTicket={pres:pick('R'),vp:pick('R',1)};
['G','L','I','PSL'].forEach(p=>gameData.thirdTickets[p]={pres:pick(p),vp:pick(p)});
gameData.currentWeek=0;gameData.funds=100;gameData.energy=8;
GroundOps.initGroundOps();DigitalAds.initDigitalAds();PolicyManager.init();
Counties.loadCountyData(function(){});
initInterestGroupTurnout();

var baselines=JSON.parse(contextBaselineText).counties;
assert.equal(Object.keys(Counties.countyData).length,3143);
Object.keys(baselines).forEach(function(f){var c=Counties.countyData[f];assert.ok(c,f);assert.equal(c.regVoters,baselines[f].registered,f);assert.ok(Math.abs(c.regVoters*c.turnoutBase-baselines[f].baselineVotes)<0.1,f);});
assert.equal(Counties.countyData['48261'].p,330);
assert.equal(Counties.countyData['17031'].regVoters,3356786);
var saveRate=Election.getCountyTurnoutRate;Election.getCountyTurnoutRate=function(c){return c.turnoutBase;};
for(var f of ['17031','48261','48301']){var c=Counties.countyData[f],b=baselines[f];var votes=Election.calculateCountyReportedVotes(c,1,1,1);var sum=Object.values(votes).reduce((a,x)=>a+x,0);assert.ok(Math.abs(sum-b.baselineVotes)<8,f+': '+sum+' vs '+b.baselineVotes);c.reportedVotes=votes;var dist=Counties.getCountyVotesForAllocation(c,true);assert.equal(Object.values(dist).reduce((a,x)=>a+x,0),sum);console.log(f+' ballots '+sum);}
assert.equal(Election.getCountyVoterPool(Counties.countyData['17031'],0,1,1),0);
assert.equal(Election.getCountyVoterPool(Counties.countyData['17031'],1,0,1),0);
Election.getCountyTurnoutRate=saveRate;
gameData.currentWeek=1;gameData.weeklyAverageHistory={IA:[{week:0,date:'2028-01-01',avg:{D:44,R:47,Undecided:9}},{week:1,date:'2028-01-08',avg:{D:43,R:48,Undecided:9}}]};gameData.pollingAverages={IA:{D:43,R:48,Undecided:9}};
var chart = Polling.renderPollingChartSVG('IA');
assert.ok(chart.includes('poll-legend-item'));
assert.ok(chart.includes('aria-label'));
assert.ok(!chart.includes('Undecided'));
assert.ok(chart.includes('onfocus='));
assert.equal((chart.match(/class="poll-series"/g) || []).length, 2);
// Undecided may exceed all candidates without stretching the candidate chart.
gameData.weeklyAverageHistory.IA[0].avg.Undecided = 80;
assert.equal(Polling.renderPollingChartSVG('IA'), chart);
assert.ok(chart.includes('50.9%'));
var elements={ 'polls-history-modal':{classList:{remove:function(){}}},'polls-history-title':{},'polls-history-content':{} };
document.getElementById=function(id){return elements[id]||null;};
gameData.pollingHistory={IA:[{week:1,date:'2028-01-08',pollster:'Test Poll',poll:{D:43,R:48,Undecided:9},sampleSize:800}]};
Polling.ensureWeeklyHistoryThrough=function(){}; Polling.openPollsModal('IA');
assert.ok(elements['polls-history-content'].innerHTML.includes('poll-survey'));assert.ok(elements['polls-history-content'].innerHTML.includes('<img'));assert.ok(elements['polls-history-content'].innerHTML.includes('poll-chart'));
var series={style:{}}, button={value:'true',getAttribute:function(){return this.value;},setAttribute:function(_,v){this.value=v;},closest:function(){return {querySelector:function(){return series;}};}};
Polling.toggleChartSeries(button,0);assert.equal(button.value,'false');assert.equal(series.style.display,'none');Polling.toggleChartSeries(button,0);assert.equal(button.value,'true');assert.equal(series.style.display,'');

// Opening week has no previous value: never subtract a null snapshot as zero.
var opening = Utils._getRankedCandidates({D:42,R:41},null);
assert.ok(opening.every(function(row){return !row.hasPrevious && row.delta===0;}));
assert.ok(!Utils.buildCandidateRankedListHTML({D:42,R:41},null,'USA').includes('cpl-delta-pos'));
var changed = Utils._getRankedCandidates({D:44,R:39},{D:42,R:41});
assert.equal(changed.find(function(row){return row.party==='D';}).delta,2);
assert.equal(changed.find(function(row){return row.party==='R';}).delta,-2);
// Weekly snapshot includes the displayed frozen national value, every state and every county.
gameData.frozenPollSnapshot={USA:{D:43,R:48},IA:{D:40,R:50}};
console.time('capture polling snapshot');Campaign.capturePreviousPolling();console.timeEnd('capture polling snapshot');
assert.equal(gameData.pollCache.USA.D,43);assert.equal(gameData.pollCache.IA.D,40);
assert.ok(Object.keys(gameData.pollCache.county).length>3100);
gameData.frozenPollSnapshot.USA.D=44;assert.equal(gameData.pollCache.USA.D,43);
var beforeAverage=JSON.stringify(gameData.pollingAverages), chartBefore=Polling.renderPollingChartSVG('IA');
assert.ok(elements['polls-history-content'].innerHTML.includes('poll-location-select'));
assert.ok(elements['polls-history-content'].innerHTML.includes('pollster-filter-checkbox'));
assert.ok(elements['polls-history-content'].innerHTML.includes('do not affect') || elements['polls-history-content'].innerHTML.includes('remain unchanged'));
var boxes=[{value:'0',checked:false},{value:'1',checked:true}],cards=[{dataset:{pollsterIndex:'0'},hidden:false},{dataset:{pollsterIndex:'1'},hidden:false}],status={},empty={};
elements['poll-filter-status']=status;elements['poll-filter-empty']=empty;
elements['polls-history-content'].querySelectorAll=function(selector){return selector==='.pollster-filter-checkbox'?boxes:cards;};
Polling.filterModalPollsters();assert.equal(cards[0].hidden,true);assert.equal(cards[1].hidden,false);assert.equal(status.textContent,'Showing 1 of 2 polls');
Polling.setAllModalPollsters(false);assert.equal(empty.hidden,false);Polling.setAllModalPollsters(true);assert.equal(empty.hidden,true);
assert.equal(JSON.stringify(gameData.pollingAverages),beforeAverage);assert.equal(Polling.renderPollingChartSVG('IA'),chartBefore);
var repairs=0;Polling.ensureWeeklyHistoryThrough=function(){repairs++;};
gameData.pollingAverages.WI={D:46,R:42,Undecided:12};gameData.weeklyAverageHistory.WI=[{week:1,date:'2028-01-08',avg:{D:46,R:42,Undecided:12}}];
var beforeChange=JSON.stringify(gameData.pollingAverages);Polling.changeModalLocation('WI');
assert.equal(repairs,0);assert.equal(JSON.stringify(gameData.pollingAverages),beforeChange);assert.ok(elements['polls-history-title'].innerText.includes('WISCONSIN'));assert.ok(elements['polls-history-content'].innerHTML.includes('value="WI" selected'));
Polling.changeModalLocation('USA');assert.ok(elements['polls-history-title'].innerText.includes('NATIONAL'));assert.ok(elements['polls-history-content'].innerHTML.includes('value="USA" selected'));
var focused=false;Polling._modalReturnFocus={focus:function(){focused=true;}};elements['polls-history-modal'].classList.add=function(){};document.removeEventListener=function(){};Polling.closePollsModal();assert.ok(focused);
console.log('PASS all 3143 calibrated rolls, polling snapshots and explorer filters');
`,context,{filename:'targeted-invariants'});
