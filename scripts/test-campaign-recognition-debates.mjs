import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read = p => fs.readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const candidates={a:{id:'a',name:'Alpha',party:'D',debateSkill:8,issuePositions:{economy:0}},b:{id:'b',name:'Beta',party:'R',debateSkill:5,issuePositions:{economy:0}}};
const context=vm.createContext({console,Date,Math,Number,Object,Array,String,JSON,Map,Set,
    gameData:{candidate:candidates.a,selectedParty:'D',currentDate:new Date('2027-10-25T12:00:00Z'),currentWeek:7,energy:5,pendingActions:[],thirdTickets:{}},
    Utils:{getActiveCandidates:()=>Object.values(candidates).map(c=>({cand:c,party:c.party})),shuffleArray:x=>x,isThirdParty:()=>false,addLog(){},showToast(){}},
    IssueModel:{candidate:id=>candidates[id]},Campaign:{getFavorability:()=>0.5},CORE_ISSUES:[{id:'economy',name:'Economy'}],
    Persuasion:{queueAction(a){context.gameData.pendingActions.push(a);context.gameData.energy-=a.cost.energy;return true;}},
    document:{getElementById(){return null;},createElement(){return {classList:{remove(){},add(){}},innerHTML:''};},body:{appendChild(){}}}});
context.window=context;
vm.runInContext(read('js/favorability.js'),context);
vm.runInContext(read('js/debates.js'),context);
vm.runInContext(read('js/newspaper.js'),context);
vm.runInContext(`
Favorability.init();
var before=Favorability.get('a');
Favorability.change('a',-1,{recognition:4,stateCode:'WI'});
var neg=gameData.candidateOpinion.impressions.a.states.WI.negative;
if(!(neg>0))throw Error('Attack failed to create a negative first impression');
var reach1=gameData.candidateOpinion.recognition.a.states.WI;
Favorability.change('a',-1,{recognition:4,stateCode:'WI'});
var reach2=gameData.candidateOpinion.recognition.a.states.WI-reach1;
if(!(reach2<reach1))throw Error('Repeated exposure must have diminishing reach');
Favorability.change('a',0,{recognition:3,impression:'neutral'});
var opinion=Favorability.get('a');
if(!(opinion.recognition>before.recognition&&opinion.neutral>0))throw Error('Recognition and neutral impressions must be visible');
if(Math.abs(opinion.favorable+opinion.unfavorable+opinion.noOpinion-100)>1e-8)throw Error('Opinion shares must sum to 100');
Debates.setFocus('economy'); Debates.queuePrep();
if(gameData.pendingActions.length!==1||gameData.energy!==3||gameData.debateFocus!=='economy')throw Error('Global preparation must queue without a selected state');
Debates.queuePrep();if(gameData.pendingActions.length!==1)throw Error('Cannot queue duplicate prep');
Debates.recordResult({label:'Test debate'},[{candidate:gameData.candidate,score:8},{candidate:IssueModel.candidate('b'),score:5}],[{id:'economy',name:'Economy'}]);
var rows=gameData.debateResults[0].results;
if(Math.abs(rows.reduce((s,r)=>s+r.poll,0)-100)>1e-8||rows[0].id!=='a')throw Error('Debate results must score each participant and sum to 100');
gameData.weeklyNewsEvents=['Alpha held a rally in Wisconsin.'];gameData.funds=5;
var paper=Newspaper.generateContent();
if(!paper.articles.some(a=>a.tag==='POST-DEBATE VIEWER POLL'&&a.blurb.includes('Alpha')&&a.blurb.includes('Beta')))throw Error('Newspaper must report actual debate participants');
if(!paper.articles.some(a=>a.blurb.includes('rally in Wisconsin')))throw Error('Newspaper must report recorded events');
`,context);
console.log('Recognition, first impressions, global debate prep, debate polling and event-driven newspaper checks passed.');
