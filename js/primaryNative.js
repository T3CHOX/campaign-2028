/* Primaries are a campaign phase, not a second game UI. The existing campaign
 * owns actions, costs, ads, field operations, opinion, and the weekly clock.
 * This boundary supplies candidate-level polls and nomination rules. */
var PrimaryNative = (function () {
    'use strict';
    // A recovered script request must not wrap the shared engine twice.
    if(typeof window!=='undefined'&&window.PrimaryNative)return window.PrimaryNative;
    if(typeof AdEngine==='undefined'){
        if(typeof window!=='undefined'&&window.AdEngine){
            var AdEngine=window.AdEngine;
        }else{
            var fallbackAdEngine={
                sponsor:function(config){return(typeof IssueModel!=='undefined'&&IssueModel.candidate)?IssueModel.candidate(config&&config.sponsorId||(typeof gameData!=='undefined'&&gameData.candidate&&gameData.candidate.id)):null;},
                framePenalty:function(){return 0;},
                quote:function(config){return{ok:true,cost:Number(config&&config.budget||0)};},
                buy:function(config){return{ok:true,cost:Number(config&&config.budget||0),id:'ad-'+Date.now()};},
                counties:function(){return[];},
                deliver:function(){},
                processWeekly:function(){},
                refresh:function(){if(typeof Electorate!=='undefined'&&Electorate.recompute)Electorate.recompute();}
            };
            if(typeof window!=='undefined')window.AdEngine=fallbackAdEngine;
            var AdEngine=fallbackAdEngine;
        }
    }
    var dependencies={
        Utils:typeof Utils,IssueModel:typeof IssueModel,Electorate:typeof Electorate,
        Counties:typeof Counties,Persuasion:typeof Persuasion,
        AdEngine:typeof AdEngine!=='undefined'?typeof AdEngine:(typeof window!=='undefined'&&typeof window.AdEngine),
        Campaign:typeof Campaign,Polling:typeof Polling,PolicyManager:typeof PolicyManager,
        Debates:typeof Debates,Scandals:typeof Scandals,OppoResearchUI:typeof OppoResearchUI,
        Endorsers:typeof Endorsers,GroundOps:typeof GroundOps,MichiganModel:typeof MichiganModel,
        app:typeof app,PrimaryUI:typeof PrimaryUI,SimulationState:typeof SimulationState,
        PrimaryCampaign:typeof PrimaryCampaign,PrimaryIntegration:typeof PrimaryIntegration,
        shiftGroupSupport:typeof shiftGroupSupport,addCampaignGroupMomentum:typeof addCampaignGroupMomentum
    };
    var missing=Object.keys(dependencies).filter(function(name){return dependencies[name]==='undefined';});
    if(missing.length)throw new Error('The campaign could not start because '+missing.join(', ')+' did not load. Reload the preview to load the shared campaign files.');
    var advancing=false, initializing=false, aiActor=null, cache={}, opinionCache={}, voteOwners=new WeakMap(), lastRevision='', opener=null, focusedParty=null;
    function getFocusedParty(){return focusedParty||(state()&&state().playerParty)||'D';}
    function setFocusedParty(party){
        if(!state()||!state().parties[party])return;
        focusedParty=party;
        updatePartyPollSnapshot();
        var toggle=el('primary-party-toggle');
        if(toggle)Array.prototype.forEach.call(toggle.querySelectorAll('.primary-party-btn'),function(button){var selected=button.id==='primary-party-btn-'+party;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',selected?'true':'false');});
        var sel=el('primary-party-select');if(sel&&sel.value!==party)sel.value=party;
        var btnD = el('primary-party-btn-D');
        var btnR = el('primary-party-btn-R');
        if (btnD) {
            if (party === 'D') btnD.classList.add('active');
            else btnD.classList.remove('active');
        }
        if (btnR) {
            if (party === 'R') btnR.classList.add('active');
            else btnR.classList.remove('active');
        }
        if(typeof Campaign!=='undefined'){
            if(gameData.inCountyView && typeof Counties !== 'undefined'){
                Counties.colorCountyMap();
                Counties.updateCountyViewStats();
                if(gameData.selectedCounty) {
                    Counties.selectCounty(gameData.selectedCounty);
                } else if(gameData.selectedState) {
                    Campaign.clickState(gameData.selectedState);
                }
            } else {
                Campaign.colorMap();
                if(gameData.selectedCounty&&typeof Counties!=='undefined')Counties.selectCounty(gameData.selectedCounty);
                else if(gameData.selectedState)Campaign.clickState(gameData.selectedState);
                else Campaign.clickNational();
            }
        }
    }
    function state(){return PrimaryCampaign.state();}
    function active(){return !!(state()&&state().nativeCampaign&&state().phase==='primary'&&!initializing);}
    function player(){return PrimaryCampaign.player();}
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
    function copy(v){return JSON.parse(JSON.stringify(v));}
    function clamp(n,a,b){return Math.max(a,Math.min(b,n));}
    function el(id){return document.getElementById(id);}
    function contest(code,party){var list=PrimaryCampaign.getContests(party||getFocusedParty()).filter(function(c){return c.state===code&&c.delegates;});return list.find(function(c){return c.status==='scheduled';})||list[list.length-1];}
    function invalidate(){cache={};opinionCache={};primaryModels={};lastRevision='';}
    function checkRevision(){var key=state().revision+'|'+Electorate.revision;if(key!==lastRevision){cache={};opinionCache={};primaryModels={};Electorate.overlayCache.clear();lastRevision=key;}}
    function live(code,party){
        party=party||getFocusedParty();
        checkRevision();var p=state(),key=(code||'USA')+'|'+party,c=code&&contest(code,party);
        if(c&&c.status==='complete'&&c.result){
            p.nativeClosedTruth=p.nativeClosedTruth||{};
            if(!p.nativeClosedTruth[key]){
                var finalTruth=copy(PrimaryCampaign.truth(party,code,c)),recorded=c.result.countyFirstPreferenceEstimates;
                // County results are recorded first-preference estimates. Keep
                // them fixed even after candidates withdraw or sign a deal.
                if(recorded){
                    Object.keys(recorded).forEach(function(id){
                        var before=finalTruth.counties[id]||{},after=recorded[id],cells=finalTruth.countyCells&&finalTruth.countyCells[id];
                        if(Array.isArray(cells))cells.forEach(function(cell){cell.votes=cell.votes.map(function(v,i){var candidate=p.parties[party].roster[i];return before[candidate]?v*(after[candidate]||0)/before[candidate]:0;});cell.total=cell.votes.reduce(function(n,v){return n+v;},0);});
                        finalTruth.counties[id]=copy(after);
                    });
                }
                if(c.result.shares){finalTruth.shares={};Object.keys(c.result.shares).forEach(function(id){finalTruth.shares[id]=c.result.shares[id]/100;});}
                finalTruth.undecided=0;p.nativeClosedTruth[key]=finalTruth;
            }
            return p.nativeClosedTruth[key];
        }
        if(cache[key]) return cache[key];
        if(code && code !== 'USA'){
            var usaKey = 'USA|' + party;
            if(!cache[usaKey]){
                cache[usaKey] = PrimaryCampaign.truth(party, null, null);
            }
            if(cache[usaKey] && cache[usaKey].stateBreakdowns && cache[usaKey].stateBreakdowns[code]){
                cache[key] = cache[usaKey].stateBreakdowns[code];
                return cache[key];
            }
        }
        return cache[key]||(cache[key]=PrimaryCampaign.truth(party,code||null,c||null));
    }
    function syncPlayer(){
        if(!active())return;
        var a=player(),before=a.funds;a.funds=gameData.funds;a.energy=gameData.energy;a.maxEnergy=gameData.maxEnergy;
        if(a.funds>before)a.raised+=a.funds-before;else a.spent+=before-a.funds;
        a.favorability=gameData.favorability;a.credibility=gameData.credibility;a.momentum=(gameData.campaignMomentum||0)*20;
        a.candidate=gameData.candidate;a.candidate.funds=a.funds;
        a.priorities=CampaignPriorities.forCandidate(a.candidate).slice();
        CORE_ISSUES.forEach(function(i){a.platform[i.id]=IssueModel.getPosition(a.candidate,i.id).id;});
        var g=gameData.groundOps;if(g)Object.keys(STATES).forEach(function(code){var o=PrimaryCampaign.org(a,code);o.offices=g.offices[code].count;o.staff=g.staffLevels[code];o.volunteers=g.volunteerPools[code];o.file=g.voterFiles[code].quality;o.contacts=g.contactHistory[code].cumulativeContacts;o.gotvUntil=g.gotv[code].activated?state().week+1:-1;o.captains=Math.max(o.captains,Math.floor(o.staff/5));});
        a.nativeEndorsers={relationships:copy(Endorsers.relationships),rallyCredits:copy(Endorsers.rallyCredits)};
        PrimaryCampaign.touch();invalidate();
    }
    function fromPrimary(){
        if(!active())return;var a=player();if(Number.isFinite(gameData.favorability)&&Math.abs(a.favorability-gameData.favorability)>0.0001)Favorability.change(a.id,(a.favorability-gameData.favorability)*200);gameData.candidate=a.candidate;gameData.playerCandidate=a.id;
        gameData.funds=a.funds;gameData.energy=a.energy;gameData.maxEnergy=a.maxEnergy;gameData.favorability=a.favorability;gameData.credibility=a.credibility;gameData.campaignMomentum=clamp(a.momentum/20,-1,1);
        gameData.campaignPriorities=gameData.campaignPriorities||{};gameData.campaignPriorities[a.id]=a.priorities.slice();Electorate.invalidate();
    }
    function installControls(){
        var old=el('primary-general-toolbar');if(old && typeof old.remove==='function')old.remove();else if(old&&old.parentNode)old.parentNode.removeChild(old);
        var node=el('campaign-nominations-button'),host=document.querySelector('#game-screen .hud-actions');if(!host)return;
        if(!node){node=document.createElement('button');node.id='campaign-nominations-button';node.className='hud-small-btn';node.title='Nominations, calendar and agreements';node.setAttribute('aria-label',node.title);node.innerHTML='<i class="fa-solid fa-landmark"></i>';node.onclick=function(){openNominations();};host.prepend(node);}
        node.hidden=!state();document.body.classList.toggle('native-primary-campaign',active());
        document.body.classList.toggle('primary-general-preview',active() && Campaign.mapMode==='general_preview');

        // Update campaign mode options
        var modeSelect = el('campaign-mode-select');
        if(modeSelect){
            if(active()){
                if(!modeSelect.dataset.primaryConfigured){
                    modeSelect.dataset.primaryConfigured = 'true';
                    modeSelect.innerHTML = 
                        '<option value="margin">PRIMARY ELECTIONS</option>' +
                        '<option value="general_preview">GENERAL ELECTION</option>' +
                        '<option value="favorability">FAVORABILITY</option>' +
                        '<option value="support">SUPPORT</option>' +
                        '<option value="turnout">TURNOUT</option>' +
                        '<option value="ev">DELEGATES</option>' +
                        '<option value="population">POPULATION</option>' +
                        '<option value="grassroots">GRASSROOTS DONATIONS</option>';
                    if(Campaign.mapMode) modeSelect.value = Campaign.mapMode;
                }
            } else if(modeSelect.dataset.primaryConfigured){
                delete modeSelect.dataset.primaryConfigured;
                modeSelect.innerHTML = 
                    '<option value="margin">LEAN</option>' +
                    '<option value="support">SUPPORT</option>' +
                    '<option value="ev">EV</option>' +
                    '<option value="population">POPULATION</option>' +
                    '<option value="turnout">TURNOUT</option>' +
                    '<option value="mediaMarkets">MEDIA MARKETS</option>' +
                    '<option value="playerTurnout">PLAYER</option>' +
                    '<option value="opponentTurnout">OPPONENT</option>' +
                    '<option value="favorability">FAVORABILITY</option>' +
                    '<option value="grassroots">GRASSROOTS DONATIONS</option>';
            }
        }

        // Toggle party buttons visibility based on active map mode
        var partyToggle = el('primary-party-toggle');
        if(partyToggle){
            if(active() && (Campaign.mapMode === 'margin' || Campaign.mapMode === 'primary_elections' || !Campaign.mapMode)){
                partyToggle.classList.remove('hidden');
                var focused = getFocusedParty();
                Object.keys(state().parties).forEach(function(code){
                    if(code === 'D' || code === 'R' || state().parties[code].roster.length < 2) return;
                    var id = 'primary-party-btn-' + code, button = el(id);
                    if(!button){
                        button = document.createElement('button'); button.type = 'button'; button.id = id;
                        button.className = 'primary-party-btn';
                        button.onclick = function(){ setFocusedParty(code); };
                        var images = {G:'grn', L:'lib', PSL:'psl', I:'ind'};
                        var label = (typeof PARTIES !== 'undefined' && PARTIES[code] && PARTIES[code].name) || code;
                        button.title = label + ' Primary'; button.setAttribute('aria-label', button.title);
                        button.innerHTML = '<img src="images/party-' + (images[code] || 'ind') + '.png" alt="">';
                        partyToggle.appendChild(button);
                    }
                });
                Array.prototype.forEach.call(partyToggle.querySelectorAll('.primary-party-btn'), function(button){
                    var code = button.id.replace('primary-party-btn-', '');
                    var visible = code === 'D' || code === 'R' || (state().parties[code] && state().parties[code].roster.length > 1);
                    button.hidden = !visible;
                    button.classList.toggle('active', code === focused);
                    button.setAttribute('aria-pressed', code === focused ? 'true' : 'false');
                });
                var btnD = el('primary-party-btn-D');
                var btnR = el('primary-party-btn-R');
                if(btnD) { if(focused === 'D') btnD.classList.add('active'); else btnD.classList.remove('active'); }
                if(btnR) { if(focused === 'R') btnR.classList.add('active'); else btnR.classList.remove('active'); }
            } else {
                partyToggle.classList.add('hidden');
            }
        }

        var option=document.querySelector('#campaign-mode-select option[value="ev"]');if(option)option.textContent=active()?'DELEGATES':'EV';
        var grassroots=el('grassroots-cand-select');
        if(grassroots){
            if(!grassroots.dataset.generalOptions)grassroots.dataset.generalOptions=grassroots.innerHTML;
            if(active()){var signature=state().playerParty+':'+state().parties[state().playerParty].roster.join(',');if(grassroots.dataset.primaryField!==signature){grassroots.innerHTML='<option value="player">PLAYER</option>'+PrimaryCampaign.roster(state().playerParty,true).map(function(a){return '<option value="'+esc(a.id)+'">'+esc(a.candidate.name)+'</option>';}).join('');grassroots.dataset.primaryField=signature;MichiganModel.activeGrassrootsViewCandidate='player';}}
            else if(grassroots.dataset.primaryField){grassroots.innerHTML=grassroots.dataset.generalOptions;delete grassroots.dataset.primaryField;MichiganModel.activeGrassrootsViewCandidate='player';}
        }
        var label=document.querySelector('.hud-ev-label');if(label&&!active())label.textContent='270 TO WIN';
        ['dem','rep'].forEach(function(side){var img=el('hud-'+side+'-vp-img');if(img)img.hidden=active();if(!active()&&el('hud-'+side+'-pres-img'))el('hud-'+side+'-pres-img').hidden=false;});
        if(active()&&typeof Campaign!=='undefined'&&Campaign.setMapMode){
            Campaign.setMapMode(Campaign.mapMode||'margin');
        }
    }
    async function initialize(){
        var p=state(),a=player();initializing=true;
        try{
            PrimaryIntegration.syncTickets();gameData.candidate=a.candidate;gameData.playerCandidate=a.id;
            (a.party==='D'?gameData.demTicket:a.party==='R'?gameData.repTicket:gameData.thirdTickets[a.party]).pres=a.candidate;
            gameData.currentWeek=p.week;gameData.currentDate=new Date(p.date+'T12:00:00');gameData.campaignStart=PrimaryRules.startDate;
            gameData.funds=a.funds;gameData.energy=a.energy;gameData.maxEnergy=a.maxEnergy;gameData.favorability=a.favorability;gameData.credibility=a.credibility;gameData.campaignMomentum=a.momentum;
            gameData.liveGroups=copy(INTEREST_GROUPS);initializeInterestGroupSupport();gameData.issueSalience=copy(ISSUE_SALIENCE);
            initInterestGroupTurnout();if(typeof initCoalitionStatus==='function')initCoalitionStatus();
            GroundOps.initGroundOps();Object.keys(STATES).forEach(function(code){var o=PrimaryCampaign.org(a,code),g=gameData.groundOps;g.offices[code]={count:o.offices,quality:Math.min(1,o.offices*0.5),weekOpened:Array(o.offices).fill(p.week)};g.staffLevels[code]=o.staff;g.volunteerPools[code]=o.volunteers;g.voterFiles[code]={quality:o.file,coverage:0.1};g.contactHistory[code]={cumulativeContacts:o.contacts};});
            DigitalAds.initDigitalAds();Favorability.init();Endorsers.init();EndorserSystem.init();
            MichiganModel.grassrootsTotals={byCounty:{},byState:{},national:{}};MichiganModel.predictionsCache={};MichiganModel.initStateIntelligence();gameData.groupPolls={};
            gameData.campaignPriorities={};Object.values(p.actors).forEach(function(actor){gameData.campaignPriorities[actor.id]=actor.priorities.slice();actor.candidate.funds=actor.funds;});
            Electorate.initialize();p.nativeCampaign=true;p.nativeSimulationVersion=2;
            // Old primary saves may have prepaid actions. Refund them once;
            // from here on the original campaign queue owns player actions.
            p.pendingActions=p.pendingActions.filter(function(q){if(q.actorId!==a.id)return true;a.funds+=q.funds;a.energy=Math.min(a.maxEnergy,a.energy+q.energy);a.spent=Math.max(0,a.spent-q.funds);return false;});
            voteOwners=new WeakMap();Object.values(Counties.countyData).forEach(function(c){voteOwners.set(c.v,c);});
        }finally{initializing=false;}
        fromPrimary();PrimaryCampaign.rebuild();Electorate.invalidate();Electorate.recompute();publish();GroupPolling.publish(gameData.currentWeek);
        if(typeof Polling!=='undefined'){
            Polling.init(true);
            Polling.generatePrimaryPollsForWeek(0,false);
            Polling.calculatePrimaryAveragesForWeek(0);
        }
        Screens.goTo('game-screen');Campaign.restoreStateActionGrid();PrimaryIntegration.renderMap();Campaign.clickNational();
        if(typeof Campaign!=='undefined'&&Campaign.setMapMode)Campaign.setMapMode(Campaign.mapMode||'margin');
        Utils.addLog('Primary campaign begins. Use the map and campaign actions to win your party’s nomination.');
    }
    function alignment(a,group,issue){var profile=Electorate.profile(group,issue);return profile.distribution.reduce(function(n,w,i){return n+w*IssueModel.agreement(issue,a.platform[issue],IssueModel.positions[i].id);},0);}
    var primaryModels={};
    function modelFor(party){
        checkRevision();var key=party+'|'+state().revision+'|'+Electorate.revision;
        if(primaryModels[key])return primaryModels[key];
        var model=Electorate.compileCandidates(PrimaryCampaign.roster(party).map(function(a){return a.candidate;}));
        Object.keys(model.groups).forEach(function(group){model.groups[group].scores=model.groups[group].scores.map(function(score,i){
            var candidate=model.candidates[i],effect=_getCandidateGroupEffectValue(candidate,group,'support'),momentum=gameData.campaignGroupMomentum&&gameData.campaignGroupMomentum[group];
            return score+(effect*0.025+(momentum&&momentum[candidate.id]||0)*0.035)/Electorate.tuning.policy;
        });});
        primaryModels[key]=model;return model;
    }
    function groupBase(county,group){
        var list=PrimaryCampaign.roster(state().playerParty),logs=list.map(function(a){return PrimaryCampaign.candidateScore(a,county,group,contest(county.s));}),max=Math.max.apply(null,logs);
        return Electorate.normalize(logs.map(function(v){return Math.exp(v-max);}));
    }
    function voterResponse(county,group,base,rate,party){
        party=party||state().playerParty;var model=modelFor(party);
        return Electorate.response(county,group,base,{primary:true,party:party,model:model,turnoutBase:rate,turnoutMultiplier:function(candidate,c,g,overlay){
            var a=PrimaryCampaign.actor(candidate.id),mult=turnoutMultiplier(a,c,g);
            if(a.id===state().playerId&&overlay){var baseline=BASE_TURNOUT_RATES[Electorate.rootGroup(g)]||0.6,current=gameData.interestGroupTurnout[Electorate.rootGroup(g)],racial=current===undefined?1:clamp(current/baseline,0.5,1.6);mult*=0.6+0.4*overlay.turnoutRatio/Math.max(0.1,racial);}
            return clamp(mult+_getCandidateGroupEffectValue(candidate,g,'turnout')*0.008,0.1,2);
        }});
    }
    function undecided(county){return live(county.s).undecided;}
    function campaignScore(a,c,group){
        checkRevision();var key=a.id+'|'+(c.fips||c.s),op=opinionCache[key]||(opinionCache[key]=Favorability.get(a.id,c));
        var value=op.net*0.007+(100-op.noOpinion-a.awareness*100)*0.003+(a.nativeSupport&&a.nativeSupport[c.fips]||0)*0.035;
        EndorserSystem.getEndorsersForCandidate(a.id).forEach(function(e){if(e.state==='National'||e.state===c.s)value+=(e.baseInfluence||0.05)*(e.targetGroupId?Electorate.share(c,e.targetGroupId):1);});
        return value;
    }
    function turnoutMultiplier(a,c,group){
        var isPlayer=a.id===state().playerId,parent=Electorate.rootGroup(group),base=BASE_TURNOUT_RATES[parent]||0.6,current=gameData.interestGroupTurnout[parent];
        var ratio=isPlayer&&current!==undefined?clamp(current/base,0.5,1.6):1;
        var field=isPlayer&&STATES[c.s]?(GroundOps.getPassiveOfficeBonus(c.s)||0)+(GroundOps.getGOTVLift(c.s)||0):0;
        var personal=c.partyMobilization&&(c.partyMobilization[a.id]||0),legacy=isPlayer&&c.partyMobilization&&(c.partyMobilization[a.party]||0);
        var boost=isPlayer&&c.turnout?((a.party==='D'||a.party==='R')?(c.turnout.player||1)-1:(c.turnout.thirdParty||0.7)/0.7-1):0;
        var regional = Counties.getCandidateRegionalTurnoutBonus ? Counties.getCandidateRegionalTurnoutBonus(a.candidate,c) : 0;
        return clamp(ratio*(1+boost)+field*2+(personal||0)*2+(legacy||0)*2+regional,0.25,1.8);
    }
    function shift(c,id,amount,silent){var a=PrimaryCampaign.actor(id)||player();if(!c||!a)return;a.nativeSupport=a.nativeSupport||{};a.nativeSupport[c.fips]=clamp((a.nativeSupport[c.fips]||0)+amount,-20,20);if(!silent){PrimaryCampaign.touch();invalidate();}}
    function pollMap(code,party){
        var p=state(),partyKey=party||getFocusedParty(),key=(code||'USA')+'|'+partyKey;
        if(p.nativePolls&&p.nativePolls[key])return p.nativePolls[key];
        if(partyKey===p.playerParty&&p.nativePolls&&p.nativePolls[code||'USA'])return p.nativePolls[code||'USA'];
        var out={},c=code&&contest(code,partyKey);
        if(c&&c.result&&c.result.shares){
            (p.parties[partyKey].roster||[]).forEach(function(id){out[id]=c.result.shares[id]||0;});
            out.Undecided=0;return out;
        }
        var rows=PrimaryCampaign.getPoll(partyKey,code||null);
        rows.forEach(function(r){out[r.id]=r.share*(1-(rows.undecided||0));});
        out.Undecided=(rows.undecided||0)*100;
        return out;
    }
    function updatePartyPollSnapshot(){
        var p=state();if(!p)return;
        var party=getFocusedParty(),snapshot={};
        [null].concat(Object.keys(STATES)).forEach(function(code){
            var key=code||'USA';snapshot[key]=pollMap(code,party);
        });
        gameData.frozenPollSnapshot=copy(snapshot);gameData.pollingAverages=copy(snapshot);
    }
    function publish(){
        if(!active())return;var p=state();p.nativePreviousPolls=p.nativePolls||{};p.nativePolls={};
        Object.keys(p.parties).forEach(function(party){
            var natRows=PrimaryCampaign.getPoll(party,null);
            live(null,party);
            [null].concat(Object.keys(STATES)).forEach(function(code){
                var out={},rows=code===null?natRows:PrimaryCampaign.getPoll(party,code),c=code&&contest(code,party),completed=c&&c.result;
                if(completed){p.parties[party].roster.forEach(function(id){out[id]=completed.shares[id]||0;});}
                else rows.forEach(function(r){out[r.id]=r.share*(1-(rows.undecided||0));});
                out.Undecided=completed?0:(rows.undecided||0)*100;
                p.nativePolls[(code||'USA')+'|'+party]=out;
                if(party===p.playerParty){
                    p.nativePolls[code||'USA']=out;
                    gameData.weeklyAverageHistory=gameData.weeklyAverageHistory||{};
                    var history=gameData.weeklyAverageHistory[code||'USA']||(gameData.weeklyAverageHistory[code||'USA']=[]);
                    history=history.filter(function(h){return h.week!==p.week;});
                    history.push({week:p.week,date:p.date,avg:copy(out)});
                    gameData.weeklyAverageHistory[code||'USA']=history;
                }
            });
        });
        updatePartyPollSnapshot();
        p.nativeCountyPolls={};var curParty=getFocusedParty();
        var natTruth=live(null,curParty);
        Object.keys(STATES).forEach(function(code){
            var c=contest(code,curParty);
            var truth=(c&&c.status==='complete'&&c.result)?live(code,curParty):(natTruth&&natTruth.stateBreakdowns&&natTruth.stateBreakdowns[code]?natTruth.stateBreakdowns[code]:live(code,curParty));
            if(!truth||!truth.counties)return;
            var compEst=c&&c.result&&c.result.countyFirstPreferenceEstimates;
            Object.keys(truth.counties).forEach(function(id){
                var votes=(compEst&&compEst[id])||truth.counties[id];
                if(!votes)return;
                var total=0;
                for(var k in votes){total+=votes[k];}
                var shares={};
                for(var k in votes){shares[k]=total?100*votes[k]/total:0;}
                p.nativeCountyPolls[id]=shares;
            });
        });
        p.nativeCountyBaseline=p.nativeCountyBaseline||Object.assign({},p.nativeCountyPolls);
        MichiganModel.predictionsCache={};
    }
    function projectStateDelegates(c, pcts) {
        if(!c || !c.pools || !c.pools.length) return {};
        var proj = {};
        var totalDel = c.delegates || c.pools.reduce(function(sum, p){ return sum + (p.delegates || 0); }, 0);
        if(totalDel <= 0) return {};
        var ids = Object.keys(pcts || {}).filter(function(id){ return (pcts[id] || 0) > 0; });
        if(!ids.length) return {};
        c.pools.forEach(function(pool){
            var pv = {};
            ids.forEach(function(id){ pv[id] = Math.max(1, Math.round((pcts[id] || 0) * 100)); });
            var alloc = PrimaryRules.allocate(pv, pool, c.party, ids);
            if(alloc && alloc.delegates){
                Object.keys(alloc.delegates).forEach(function(id){
                    proj[id] = (proj[id] || 0) + alloc.delegates[id];
                });
            }
        });
        return proj;
    }

    function rankedHTML(pcts,previous,targetId){
        var party=getFocusedParty(),ps=state().parties[party]||state().parties[state().playerParty];
        var tid = String(targetId || 'USA').toUpperCase();
        var isCounty = /^\d{1,5}$/.test(tid);
        var county = isCounty && Counties.countyData[Counties.normalizeFips(tid)];
        var curState = isCounty ? county && county.s : (STATES[tid] ? tid : null);
        if (!isCounty && gameData.pollCache && gameData.pollCache.primary) {
            previous = (gameData.pollCache.primary[party] || {})[tid] || null;
        }
        var c = curState ? contest(curState, party) : null;
        var isComplete = !!(c && c.status === 'complete' && c.result);
        var projected = (c && c.status === 'scheduled')
            ? projectStateDelegates(c, isCounty ? pollMap(curState, party) : pcts)
            : null;

        var voteMap = {};
        var totalContestVotes = 0;
        if (isComplete) {
            if (isCounty) {
                var normFips = Counties.normalizeFips(tid);
                var recorded = c.result.countyFirstPreferenceEstimates;
                voteMap = recorded && recorded[normFips];
                if (!voteMap) {
                    var truth = live(curState, party);
                    voteMap = (truth && truth.counties && truth.counties[normFips]) || {};
                }
            } else {
                voteMap = c.result.votes || {};
            }
            Object.keys(voteMap).forEach(function(k){
                if (k !== 'Undecided') totalContestVotes += Number(voteMap[k]) || 0;
            });
        }

        var sortedActors;
        if (isComplete) {
            sortedActors = ps.roster.map(PrimaryCampaign.actor).filter(Boolean).sort(function(a, b){
                var vDiff = (Number(voteMap[b.id]) || 0) - (Number(voteMap[a.id]) || 0);
                if (Math.abs(vDiff) > 0.001) return vDiff;
                return (pcts[b.id] || 0) - (pcts[a.id] || 0);
            });
        } else {
            var activeActors = [];
            var suspendedActors = [];
            ps.roster.map(PrimaryCampaign.actor).filter(Boolean).forEach(function(a){
                if (a.status === 'suspended') suspendedActors.push(a);
                else activeActors.push(a);
            });
            activeActors.sort(function(a, b){ return (pcts[b.id] || 0) - (pcts[a.id] || 0); });
            suspendedActors.sort(function(a, b){ return (pcts[b.id] || 0) - (pcts[a.id] || 0); });
            sortedActors = activeActors.concat(suspendedActors);
        }

        var winnerId = totalContestVotes > 0 ? Object.keys(voteMap).filter(function(id) {
            return id !== 'Undecided';
        }).sort(function(a, b) { return voteMap[b] - voteMap[a]; })[0] : null;

        var html = '<div class="cpl-list">' + sortedActors.map(function(a){
            var isSuspended = a.status === 'suspended';
            var votes = Number(voteMap[a.id]) || 0;
            var share = isComplete ? (totalContestVotes ? votes / totalContestVotes * 100 : 0) : (pcts[a.id] || 0);
            var delta = previous && previous[a.id] !== undefined ? share - previous[a.id] : null;
            var delegates = ps.delegates[a.id] || 0;
            if (c) {
                if (isComplete) {
                    delegates = (c.result.delegates && c.result.delegates[a.id]) || 0;
                } else if (projected) {
                    delegates = projected[a.id] || 0;
                }
            }
            var delText = delegates + (projected ? ' projected' : '') + (isCounty && c ? ' statewide' : '') +
                (delegates === 1 ? ' delegate' : ' delegates');

            var avatarStyle = isSuspended ? 'border-color:#555; filter: grayscale(100%); opacity: 0.45;' : 'border-color:' + a.color + ';';
            var nameStyle = isSuspended ? 'color: #888; font-weight: normal;' : '';
            var pctStyle = isSuspended ? 'color: #777; opacity: 0.6;' : 'color:' + a.color + ';';
            var deltaStr = delta === null ? '—' : ((delta >= 0 ? '+' : '') + delta.toFixed(1));
            var deltaClass = (delta === null || Math.abs(delta) < 0.05) ? 'cpl-delta-neu' : (delta > 0 ? 'cpl-delta-pos' : 'cpl-delta-neg');

            var barOrSuspended = isSuspended
                ? (isComplete ? '' : '<div class="cpl-suspended-note">Campaign Suspended</div>')
                : '<div class="cpl-bar-wrap"><div class="cpl-bar" style="width:' + Math.max(0.5, share).toFixed(1) + '%;background:' + a.color + '"></div></div>';

            var subText = '<small' + (isSuspended ? ' style="color: #666;"' : '') + '>' + delText + '</small>';

            var rightSubHtml = '';
            if (isComplete) {
                rightSubHtml = '<span class="elec-cpl-votes">' + Math.round(votes).toLocaleString() + ' votes</span>';
            } else if (!isSuspended) {
                rightSubHtml = '<span class="' + deltaClass + '">' + deltaStr + '</span>';
            }

            var winner = winnerId === a.id;
            return '<div class="cpl-row'+(winner?' primary-winner':'')+'"'+(winner?' style="--winner-color:'+esc(a.color)+'"':'')+'><img class="cpl-avatar" src="' + esc(a.candidate.img || 'images/scenario.jpg') + '" alt="" style="' + avatarStyle + '"><div class="cpl-info"><div class="cpl-name" style="' + nameStyle + '">' + esc(a.candidate.name) + (winner?' <span class="primary-winner-check" aria-label="Primary winner">&#10003;</span>':'') + '</div>' + barOrSuspended + subText + '</div><div class="cpl-pct-group"><span class="cpl-pct" style="' + pctStyle + '">' + share.toFixed(1) + '%</span>' + rightSubHtml + '</div></div>';
        }).join('');
        if (voteMap.UNCOMMITTED > 0) {
            var uncommittedDelegates = (c.result.delegates && c.result.delegates.UNCOMMITTED) || 0;
            html += '<div class="cpl-row"><i class="fa-solid fa-check-to-slot cpl-ballot-icon" aria-hidden="true"></i>' +
                '<div class="cpl-info"><div class="cpl-name">Uncommitted</div><small>' + uncommittedDelegates +
                (uncommittedDelegates === 1 ? ' delegate' : ' delegates') + '</small></div><div class="cpl-pct-group">' +
                '<span class="cpl-pct">' + (100 * voteMap.UNCOMMITTED / totalContestVotes).toFixed(1) + '%</span>' +
                '<span class="elec-cpl-votes">' + Math.round(voteMap.UNCOMMITTED).toLocaleString() + ' votes</span></div></div>';
        }
        html += '</div>';

        var uPct = Number(pcts.Undecided) || 0;
        if (pcts.Undecided === undefined && !isComplete) {
            var livePoll = live(curState, party);
            uPct = livePoll ? (livePoll.undecided || 0) * 100 : 0;
        }
        return html + Utils.buildCandidatePollingFooterHTML(tid, uPct, party, isComplete ? totalContestVotes : undefined, isCounty);
    }
    function colorFor(shares){
        if(!shares)return '#3a4454';
        var ids=Object.keys(shares).filter(function(id){return id!=='Undecided'&&!!PrimaryCampaign.actor(id);}).sort(function(a,b){return (shares[b]||0)-(shares[a]||0);});
        if(!ids.length)return '#3a4454';
        var leaderId=ids[0],leadShare=shares[leaderId]||0;
        if(leadShare<=0)return '#3a4454';
        var runnerId=ids[1],runnerShare=runnerId?(shares[runnerId]||0):0;
        var margin=leadShare-runnerShare;
        if(margin<0.1)return '#ffffff';
        var a=PrimaryCampaign.actor(leaderId),candColor=(a&&a.color)?a.color:'#00AEF3';
        var hex=candColor.replace('#','');
        if(hex.length===3)hex=hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
        var num=parseInt(hex,16);
        var cr=(num>>16)&255,cg=(num>>8)&255,cb=num&255;
        var tr=Math.round(255*0.70+cr*0.30),tg=Math.round(255*0.70+cg*0.30),tb=Math.round(255*0.70+cb*0.30);
        var dr=Math.round(cr*0.50),dg=Math.round(cg*0.50),db=Math.round(cb*0.50);
        var r,g,b;
        if(margin<=15){
            var pct=Math.sqrt(margin/15);
            r=Math.round(tr+(cr-tr)*pct);g=Math.round(tg+(cg-tg)*pct);b=Math.round(tb+(cb-tb)*pct);
        }else{
            var m=Math.min(margin,50),pct=(m-15)/35;
            r=Math.round(cr+(dr-cr)*pct);g=Math.round(cg+(dg-cg)*pct);b=Math.round(cb+(db-cb)*pct);
        }
        return 'rgb('+r+','+g+','+b+')';
    }
    function updateScore(){
        document.body.classList.remove('primary-general-preview');
        var p=state(),party=getFocusedParty(),ps=p.parties[party]||p.parties[p.playerParty],leaders=ps.roster.map(PrimaryCampaign.actor).filter(Boolean).sort(function(a,b){return (ps.delegates[b.id]||0)-(ps.delegates[a.id]||0)||(pollMap(null,party)[b.id]||0)-(pollMap(null,party)[a.id]||0);});
        var block=el('primary-delegate-display');
        if(!block){var old=document.querySelector('.hud-ev-block');if(!old)return;block=document.createElement('section');block.id='primary-delegate-display';block.className='primary-delegate-display';block.setAttribute('aria-label','Primary delegate standings');old.parentNode.insertBefore(block,old.nextSibling);}
        var assigned=leaders.reduce(function(n,a){return n+(ps.delegates[a.id]||0);},0);
        var list=leaders.map(function(a){var count=ps.delegates[a.id]||0;return '<div class="primary-delegate-candidate" title="'+esc(a.candidate.name)+': '+count+' delegates"><img src="'+esc(a.candidate.img||'images/scenario.jpg')+'" alt="" style="border-color:'+esc(a.color)+'"><span>'+esc(a.candidate.name)+'</span><strong style="color:'+esc(a.color)+'">'+count+'</strong></div>';}).join('');
        var segments=leaders.map(function(a){return '<span style="width:'+((ps.delegates[a.id]||0)/Math.max(1,ps.totalDelegates)*100)+'%;background:'+esc(a.color)+'"></span>';}).join('');
        block.innerHTML='<div class="primary-delegate-heading"><span>'+esc((typeof PARTIES!=="undefined"&&PARTIES[party]&&PARTIES[party].name)||party)+' delegates</span><span>'+assigned+' / '+ps.totalDelegates+' allocated · '+ps.majority+' to nominate</span></div><div class="primary-delegate-track" aria-hidden="true">'+segments+'</div><div class="primary-delegate-list">'+list+'</div>';
    }
    function contestLabel(c, includeDelegates) {
        if (!c) return 'No binding primary';
        var type = c.type || '';
        var label = type.includes('caucus') ? 'Caucus' : type.includes('convention') ? 'Convention' : 'Primary';
        var parts = [label];
        if (c.date) parts.push(c.date.slice(5, 10));
        if (includeDelegates) parts.push((c.delegates || 0) + ' Delegates');
        return parts.join(' \u00b7 ');
    }
    function stateInfo(code, party) {
        return contestLabel(contest(code, party), true);
    }
    function endorserRelationship(e,a){
        var p=state();p.endorserSupport=p.endorserSupport||{};var scores=p.endorserSupport[e.id]=p.endorserSupport[e.id]||{};
        p.endorserPlatformSnapshot=p.endorserPlatformSnapshot||{};
        if(!p.endorserPlatformSnapshot[a.id])p.endorserPlatformSnapshot[a.id]=Object.assign({},a.candidate.issuePositions||{});
        if(scores[a.id]===undefined){
            var base=(e.baseLean&&e.baseLean[a.party])||0;
            var faction=a.candidate.factionId||'';
            var adjustment=(e.id==='n_trump' && /america_first|populist_right/.test(faction))?18:(e.id==='n_sanders' && /activist_left|outsider_leftist/.test(faction))?18:0;
            scores[a.id]=clamp(Math.round(base*0.38+adjustment),-100,60);
        }
        return scores[a.id];
    }
    function endorserEligible(e,a){
        if(/naacp|n_aarp|n_aclu|heritage|farm_bureau|n_afb|new_georgia_project/.test(e.id))return false;
        if(e.id==='n_obama' && state().phase==='primary')return false;
        if((e.id==='n_aflcio'||e.id==='n_nea'||e.id==='n_nra') && state().phase==='primary' && state().date<'2028-06-01')return false;
        if((e.baseLean&&e.baseLean[a.party]||0)<-20)return false;
        if(e.name.toLowerCase().indexOf(a.candidate.name.toLowerCase())>=0)return false;
        var positions=a.candidate.issuePositions||{}, abortion=positions.abortion, guns=positions.guns;
        if(e.id==='n_planned_parenthood' && typeof abortion==='number' && abortion>2)return false;
        if(e.id==='n_nrtl' && typeof abortion==='number' && abortion<2)return false;
        if((e.id==='n_nra'||e.id==='n_goa') && typeof guns==='number' && guns<0)return false;
        if(/aflcio|n_uaw|n_seiu|n_teamsters/.test(e.id) && typeof positions.labor==='number' && positions.labor>=6)return false;
        var counterpart=typeof CANDIDATES!=='undefined' && CANDIDATES.find(function(c){return e.name.toLowerCase().indexOf(c.name.toLowerCase())===0;});
        if(counterpart && counterpart.id!==a.id){
            var other=counterpart.issuePositions||{},issues=Object.keys(positions).filter(function(id){return typeof positions[id]==='number'&&typeof other[id]==='number';});
            if(issues.length>=3 && issues.reduce(function(n,id){return n+Math.abs(positions[id]-other[id]);},0)/issues.length>7)return false;
        }
        return true;
    }
    function resolveEndorser(e,code){
        var p=state(),owner=PrimaryCampaign.actor(p.endorserAssignments[e.id]),all=Object.keys(p.actors).map(PrimaryCampaign.actor).filter(Boolean);
        if(owner && (owner.status==='suspended'||!endorserEligible(e,owner)||endorserRelationship(e,owner)<(e.threshold||70)-25)){
            owner.endorsements=owner.endorsements.filter(function(x){return x.id!==e.id;});delete p.endorserAssignments[e.id];
            if(owner.id===p.playerId)Endorsers.rallyCredits[e.id]=0;
            PrimaryCampaign.log(e.name+' withdrew their endorsement of '+owner.candidate.name+'.','endorsement');owner=null;PrimaryCampaign.touch();
        }
        if(owner)return;
        var eligible=all.filter(function(a){return a.status!=='suspended'&&endorserEligible(e,a);}).sort(function(a,b){return endorserRelationship(e,b)-endorserRelationship(e,a);});
        var best=eligible[0],next=eligible[1];
        if(!best || endorserRelationship(e,best)<(e.threshold||70) || (next && endorserRelationship(e,best)-endorserRelationship(e,next)<12))return;
        var group=e.id==='n_trump'?'maga':/afl|uaw|teamsters/.test(e.id)?'union':e.id==='sc_clyburn'?'black':null;
        var strength=e.id==='n_trump'?1.15:Math.min(0.30,Endorsers.getStars(e)*0.045);
        p.endorserAssignments[e.id]=best.id;best.endorsements.push({id:e.id,name:e.name,state:code,group:group,strength:strength});
        if(best.id===p.playerId && e.type==='individual')Endorsers.rallyCredits[e.id]=e.ralliesGranted||1;
        PrimaryCampaign.log(e.name+' endorsed '+best.candidate.name+'.','endorsement');PrimaryCampaign.touch();
    }
    function courtNativeEndorser(e,a,code,gain){
        var p=state(),before=endorserRelationship(e,a);p.endorserSupport[e.id][a.id]=clamp(before+gain,-100,100);
        resolveEndorser(e,code);if(a.id===p.playerId)Endorsers.relationships[e.id]=p.endorserSupport[e.id][a.id];
    }
    function reviewEndorsers(){
        var p=state();p.endorserPlatformSnapshot=p.endorserPlatformSnapshot||{};
        Object.keys(p.actors).forEach(function(id){
            var a=p.actors[id],before=p.endorserPlatformSnapshot[id]||{},now=a.candidate.issuePositions||{};
            Object.keys(p.endorserAssignments||{}).forEach(function(endId){
                if(p.endorserAssignments[endId]!==id)return;
                var issue=/planned_parenthood|n_nrtl/.test(endId)?'abortion':/n_nra|n_goa/.test(endId)?'guns':/aflcio|n_uaw|n_seiu|n_teamsters/.test(endId)?'labor':null;
                if(!issue || typeof before[issue]!=='number' || typeof now[issue]!=='number' || before[issue]===now[issue])return;
                var direction=(endId==='n_nrtl'||endId==='n_nra'||endId==='n_goa')?1:-1;
                var movement=(now[issue]-before[issue])*direction;
                if(movement<0 && p.endorserSupport[endId])p.endorserSupport[endId][id]=clamp(endorserRelationship({id:endId},a)+movement*3,-100,100);
            });
            p.endorserPlatformSnapshot[id]=Object.assign({},now);
        });
        Endorsers.db.national.forEach(function(e){resolveEndorser(e,'National');});
        Object.keys(Endorsers.db.states).forEach(function(code){Endorsers.db.states[code].forEach(function(e){if(state().endorserAssignments[e.id])resolveEndorser(e,code);});});
    }
    function refresh(){if(!active())return;Campaign.updateHUD();if(gameData.selectedCounty)Counties.selectCounty(gameData.selectedCounty);else if(gameData.selectedState)Campaign.clickState(gameData.selectedState);else Campaign.clickNational();renderNominations();}
    async function nextWeek(){
        if(advancing||!state()||state().ended)return;var p=state(),ps=p.parties[p.playerParty];
        if(ps.convention&&ps.convention.pending){openNominations('convention');return;}
        if(PrimaryRules.datePlus(p.date,7)>='2028-11-07'){Utils.showToast('Finish your nomination and ticket before beginning the general election.');openNominations('convention');return;}
        if(!p.nativeCampaign)await initialize();advancing=true;var nativeRandom=Math.random;
        try{
            Campaign.capturePreviousPolling();
            syncPlayer();Math.random=PrimaryCampaign.random;var beforeVotes={};Object.keys(Counties.countyData).forEach(function(id){beforeVotes[id]=Object.assign({},Counties.countyData[id].v);});
            // This is the original weekly transition, including the same paid
            // action queue, advertising deliveries, news, research and upkeep.
            PrimaryIntegration.advanceLegacyWeek();
            Object.keys(beforeVotes).forEach(function(id){var c=Counties.countyData[id];Object.keys(p.parties).forEach(function(party){var delta=(c.v[party]||0)-(beforeVotes[id][party]||0),a=party===p.playerParty?player():PrimaryCampaign.actor(p.parties[party].nomineeId||p.parties[party].roster[0]);if(a&&Math.abs(delta)>0.00001)shift(c,a.id,delta,true);});Object.assign(c.v,beforeVotes[id]);});
            PrimaryCampaign.touch();invalidate();
            syncPlayer();PrimaryCampaign.rebuild();
            if(gameData.debatePrepBuff)player().debatePrep=1;
            var before=p.debates.length,result=await PrimaryCampaign.advance(PrimaryIntegration.iso(gameData.currentDate),true);
            if(!result.ok){Utils.showToast(result.error);return;}
            // Preparation is consumed only if the player actually participates.
            EndorserSystem.processRetractConditions();reviewEndorsers();fromPrimary();Electorate.invalidate();PrimaryCampaign.publishPolls();publish();
            if(typeof Polling!=='undefined'){
                Polling.generatePrimaryPollsForWeek(gameData.currentWeek,true);
                Polling.calculatePrimaryAveragesForWeek(gameData.currentWeek);
                if(gameData.pollingGeneratedWeeks&&gameData.pollingGeneratedWeeks.indexOf(gameData.currentWeek)<0){
                    gameData.pollingGeneratedWeeks.push(gameData.currentWeek);
                }
            }
            Object.keys(gameData.groupPolls||{}).forEach(function(id){gameData.groupPolls[id]=gameData.groupPolls[id].filter(function(h){return h.week!==gameData.currentWeek;});});GroupPolling.publish(gameData.currentWeek);refresh();
            if(ps.convention&&ps.convention.pending||p.defeat)openNominations('convention');
            if(typeof Newspaper!=='undefined'){Newspaper.show();gameData.weeklyNewsEvents=[];}
            // Let the newspaper paint before serializing the full county save.
            if(typeof requestAnimationFrame==='function')await new Promise(function(resolve){requestAnimationFrame(resolve);});
            var saved=await PrimaryStorage.save();if(!saved.ok)Utils.showToast(saved.error);
        }finally{Math.random=nativeRandom;advancing=false;}
    }
    function planActor(a,code,options){
        var p=state(),o=PrimaryCampaign.org(a,code),issue=options.issueId||'economy';aiActor=a;
        try{
            a.candidate.funds=a.funds;
            if(a.funds<4){a.funds+=2+(a.candidate.charisma||1);a.raised+=2+(a.candidate.charisma||1);a.energy=Math.max(0,a.energy-2);}
            if (!o.offices && a.funds > 6) {
                var host = OpponentAI.pickPriorityCounty(code, a.party), before = a.funds;
                if (GroundOps.openFieldOffice(code, host, a)) { o.offices++; a.spent += before - a.funds; }
            }
            if(o.offices&&o.staff<10&&a.funds>3){a.funds-=0.9;a.spent+=0.9;o.staff+=10;}
            if(a.energy>0){Electorate.expose({stateCode:code,sponsorId:a.id,issueId:issue,type:'issue',exposure:1.3});Favorability.change(a.id,0.5,{stateCode:code,recognition:0.3});a.energy--;o.contacts+=o.staff*120;}
            a.candidate.funds=a.funds;
            var rivals=PrimaryCampaign.roster(a.party).filter(function(b){return b.id!==a.id;}),target=rivals.sort(function(x,y){return (p.parties[a.party].delegates[y.id]||0)-(p.parties[a.party].delegates[x.id]||0);})[0];
            var pact=target&&PrimaryNegotiations.activeContracts().some(function(c){return c.type==='nonaggression'&&[c.fromId,c.toId].includes(a.id)&&[c.fromId,c.toId].includes(target.id);});
            if(a.funds>5){var type=target&&!pact&&a.badWeeks>0?'attack':'issue',ad=AdEngine.buy({channel:'digital',type:type,stateCode:code,sponsorId:a.id,targetId:target&&target.id,issueId:issue,budget:Math.min(2,a.funds*0.1),intensity:1,durationWeeks:2},{batch:true});if(ad.ok){a.funds=a.candidate.funds;a.spent+=ad.cost;}}
            if(contest(code,a.party)&&contest(code,a.party).type.indexOf('caucus')>=0)o.captains=Math.max(o.captains,Math.floor(o.staff/5));
            if(p.week%4===2)a.debatePrep=1;
            if(p.week%3===0){
                var available=Endorsers.db.national.concat(Endorsers.db.states[code]||[]).filter(function(e){return !p.endorserAssignments[e.id]&&endorserEligible(e,a);});
                available.sort(function(x,y){return (endorserRelationship(y,a)+PrimaryCampaign.stable(a.id+y.id)*25)-(endorserRelationship(x,a)+PrimaryCampaign.stable(a.id+x.id)*25);});
                var e=available[0];if(e)courtNativeEndorser(e,a,e.id.indexOf('n_')===0?'National':code,6);
            }
            if(!['D','R'].includes(a.party)){var need=Object.keys(STATES).find(function(s){return a.ballotAccess[s]<100;});if(need&&a.funds>=0.5){a.funds-=0.5;a.ballotAccess[need]=Math.min(100,a.ballotAccess[need]+15);}}
        }finally{aiActor=null;Electorate.invalidate();PrimaryCampaign.touch();}
    }
    async function enterGeneral(){
        if((gameData.pendingActions||[]).length)return {ok:false,error:'Advance the week to resolve your queued campaign actions first.'};
        syncPlayer();var p=state(),messages={},a=player();
        Object.keys(Counties.countyData).forEach(function(id){var c=Counties.countyData[id];messages[id]={issueMessages:copy(c.issueMessages||{}),issueAttention:copy(c.issueAttention||{}),partyMobilization:copy(c.partyMobilization||{})};});
        p.phase='general';p.handoffDate=p.date;gameData.generalStartDate=p.date;PrimaryIntegration.syncTickets();gameData.candidate=a.candidate;gameData.vp=p.parties[a.party].vpCandidate;
        // Research already uncovered remains attached to its candidate. Future
        // research gets a general-election target selected in the same modal.
        Scandals.activeScandals.forEach(function(s){var target=PrimaryCampaign.actor(s.targetParty);if(target){s.targetId=target.id;s.targetParty=target.party;}});Scandals.pendingReveals=Scandals.pendingReveals.filter(function(s){var target=PrimaryCampaign.actor(s.targetParty);if(!target)return true;if(p.parties[target.party].nomineeId!==target.id)return false;s.targetParty=target.party;return true;});gameData.oppoResearchAllocations=null;
        Object.keys(gameData.groundOps.gotv).forEach(function(code){gameData.groundOps.gotv[code].activated=false;});
        // Preserve campaign resources and all native systems. Only rebuild the
        // electorate for the actual general-election tickets.
        Object.keys(messages).forEach(function(id){var c=Counties.countyData[id];Object.keys(p.parties).forEach(function(party){var ps=p.parties[party],nominee=PrimaryCampaign.actor(ps.nomineeId);if(!nominee)return;messages[id].partyMobilization[party]=(messages[id].partyMobilization[party]||0)+(messages[id].partyMobilization[nominee.id]||0);if(nominee.nativeSupport&&nominee.nativeSupport[id])oldShareShift(c.v,party,nominee.nativeSupport[id]*0.25);});});
        Electorate.initialize();Object.keys(messages).forEach(function(id){Object.assign(Counties.countyData[id],messages[id]);});Electorate.invalidate();Electorate.recompute();
        p.nativePollingHistory=copy(gameData.weeklyAverageHistory||{});
        gameData.groupPolls={};gameData.pollingHistory={};gameData.pollingAverages={};gameData.weeklyAverageHistory={};gameData.pollCache={};
        ['USA'].concat(Object.keys(STATES)).forEach(function(code){gameData.pollingHistory[code]=[];gameData.weeklyAverageHistory[code]=[];if(STATES[code])Counties.updateStateFromCounties(code);});
        // Retain the shared week index for active ads and field upkeep without
        // inventing general-election polls before the nomination handoff.
        gameData.pollingGeneratedWeeks=Array.from({length:gameData.currentWeek+1},function(_,i){return i-1;});
        Polling.generatePollsForWeek(gameData.currentWeek,false);Polling.calculateAveragesForWeek(gameData.currentWeek);gameData.pollingGeneratedWeeks.push(gameData.currentWeek);
        GroupPolling.publish(gameData.currentWeek);Campaign.captureFrozenSnapshot();
        closeNominations();Screens.goTo('game-screen');installControls();Campaign.updateHUD();Campaign.colorMap();if(gameData.selectedState)Campaign.clickState(gameData.selectedState);else Campaign.clickNational();
        PrimaryCampaign.log('The nomination campaign moves into the general election with its existing funds, advertising, field offices, endorsers and policy commitments.','handoff');await PrimaryStorage.save();return {ok:true};
    }
    function renderNominations(){
        var modal=el('primary-nominations-modal');if(!modal||modal.classList.contains('hidden')||!state())return;
        var p=state(),ui=PrimaryUI;if(!p.parties[ui.race])ui.race=p.playerParty;ui.selectedState=ui.selectedState||gameData.selectedState||'IA';
        var tab=ui.tab,body=tab==='calendar'?ui.calendar():tab==='negotiations'?ui.negotiations():tab==='convention'?ui.convention():tab==='map'?ui.stateDetail():ui.polls();
        var defeat=p.defeat?'<p class="ov-note">'+(p.defeat.winnerId?'Your nomination campaign has ended. Continue as '+esc(PrimaryCampaign.actor(p.defeat.winnerId).candidate.name)+'. <button class="ov-button" data-primary-action="continue-nominee">Continue as nominee</button>':'Your campaign is suspended. Advance the shared calendar to resolve the nomination.')+'</p>':'';
        el('primary-native-body').innerHTML='<div class="ov-toolbar"><label>Primary<select id="primary-native-party">'+Object.keys(p.parties).map(function(party){return '<option value="'+party+'"'+(party===ui.race?' selected':'')+'>'+esc(PARTIES[party].name)+'</option>';}).join('')+'</select></label><nav class="ov-tabs">'+[['polls','Delegates'],['calendar','Calendar'],['negotiations','Agreements'],['convention','Convention']].map(function(t){return '<button class="ov-tab" data-primary-action="tab" data-value="'+t[0]+'" aria-pressed="'+(tab===t[0])+'">'+t[1]+'</button>';}).join('')+'</nav></div>'+defeat+body+'<details class="native-primary-save"><summary>Campaign save</summary><button class="ov-button" data-primary-action="save">Save campaign</button> <button class="ov-button" data-primary-action="export">Export save</button></details>';
    }
    function openNominations(tab){
        if(!state())return;if(active())syncPlayer();var modal=el('primary-nominations-modal');
        if(!modal){modal=document.createElement('div');modal.id='primary-nominations-modal';modal.className='ov-overlay hidden';modal.innerHTML='<section class="ov-dialog ov-dialog-wide" role="dialog" aria-modal="true" aria-labelledby="primary-native-title"><header class="ov-dialog-header"><div><span class="ov-eyebrow">DECISION 2028 / CAMPAIGN DESK</span><h2 id="primary-native-title">Nominations</h2></div><button class="ov-button ov-close" id="primary-native-close" aria-label="Close nominations">×</button></header><div class="ov-dialog-body" id="primary-native-body"></div></section>';document.body.appendChild(modal);el('primary-native-close').onclick=closeNominations;modal.onclick=function(e){if(e.target===modal)closeNominations();};}
        opener=document.activeElement;PrimaryUI.tab=tab||'polls';PrimaryUI.race=state().playerParty;modal.classList.remove('hidden');renderNominations();el('primary-native-close').focus();
    }
    function closeNominations(){var modal=el('primary-nominations-modal');if(modal)modal.classList.add('hidden');if(opener&&opener.isConnected)opener.focus();}
    async function showCampaign(){
        if(!state())return;
        if(state().phase==='primary'&&!state().nativeCampaign)await initialize();
        if(active()&&state().nativeSimulationVersion!==2){state().nativeSimulationVersion=2;Electorate.invalidate();Electorate.recompute();publish();}
        closeNominations();Screens.goTo('game-screen');installControls();
        if(!el('us-map-svg'))PrimaryIntegration.renderMap();
        Campaign.updateHUD();Campaign.colorMap();
        if(gameData.selectedCounty)Counties.selectCounty(gameData.selectedCounty);
        else if(gameData.selectedState)Campaign.clickState(gameData.selectedState);
        else Campaign.clickNational();
    }
    document.addEventListener('change',function(e){if(e.target.id==='primary-native-party'){PrimaryUI.race=e.target.value;renderNominations();}});
    document.addEventListener('click',function(e){var b=e.target.closest('[data-primary-action="campaign-here"]');if(!b||!active())return;var code=b.dataset.value;if(STATES[code]){e.preventDefault();e.stopImmediatePropagation();closeNominations();Screens.goTo('game-screen');Campaign.clickState(code);}},true);
    document.addEventListener('keydown',function(e){var modal=el('primary-nominations-modal');if(!modal||modal.classList.contains('hidden'))return;if(e.key==='Escape'){e.preventDefault();closeNominations();}if(e.key==='Tab'){var nodes=Array.from(modal.querySelectorAll('button,select,input,summary,a[href]')).filter(function(n){return !n.disabled&&n.getClientRects().length;}),first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
    // Candidate identities remain separate even when every entrant has the
    // same party. Existing ads, opinion and issue screens already use IDs.
    var oldCandidates=Utils.getActiveCandidates;
    Utils.getActiveCandidates=function(){if(!active())return oldCandidates.apply(this,arguments);return PrimaryCampaign.roster(aiActor?aiActor.party:state().playerParty).map(function(a){return {party:a.party,cand:a.candidate};});};
    var oldCandidate=IssueModel.candidate;IssueModel.candidate=function(value){var id=typeof value==='object'&&value?value.id:value,a=state()&&PrimaryCampaign.actor(id);return a?a.candidate:oldCandidate.apply(this,arguments);};
    var oldInvalidate=Electorate.invalidate;Electorate.invalidate=function(){var r=oldInvalidate.apply(this,arguments);invalidate();if(active())PrimaryCampaign.touch();return r;};
    var oldCountyResult=Electorate.countyResult;Electorate.countyResult=function(c){if(!active())return oldCountyResult.apply(this,arguments);var t=live(c.s),votes=t.counties[c.fips]||{},total=Object.values(votes).reduce(function(n,v){return n+v;},0),registered=Number(c.regVoters)||Number(c.p)||0;return {byParty:votes,total:total,registered:registered,rate:registered?total/registered:0,cells:t.countyCells[c.fips]||[]};};
    var oldUpdateState=Counties.updateStateFromCounties;Counties.updateStateFromCounties=function(code){if(!active())return oldUpdateState.apply(this,arguments);var shares=pollMap(code),ids=Object.keys(shares).filter(function(id){return !!PrimaryCampaign.actor(id);}).sort(function(a,b){return shares[b]-shares[a];}),s=gameData.states[code];if(s){s.margin=(shares[ids[0]]||0)-(shares[ids[1]]||0);s.marginParty=ids[0];}};
    function getCountyPollShares(arg, party){
        var p = party || getFocusedParty();
        if(!arg) return {};
        var normFips = (typeof Counties !== 'undefined' && Counties.normalizeFips) ? Counties.normalizeFips(arg.fips || arg.id || arg) : String(arg.fips || arg);
        var countyObj = (typeof Counties !== 'undefined' && Counties.countyData) ? Counties.countyData[normFips] : arg;
        var stateCode = (countyObj && countyObj.s) || (arg && arg.s);
        if(!stateCode && typeof Counties !== 'undefined' && Counties.getStateCodeFromFips){
            stateCode = Counties.getStateCodeFromFips(String(normFips).padStart(5, '0').substring(0, 2));
        }
        var c = stateCode ? contest(stateCode, p) : null;
        if(c && c.status === 'complete' && c.result && c.result.countyFirstPreferenceEstimates && c.result.countyFirstPreferenceEstimates[normFips]){
            var v = c.result.countyFirstPreferenceEstimates[normFips];
            var tot = Object.values(v).reduce(function(sum, x){ return sum + x; }, 0);
            var res = {};
            Object.keys(v).forEach(function(k){ res[k] = tot ? (v[k] / tot) * 100 : 0; });
            res.Undecided = 0;
            return res;
        }
        var tr = stateCode ? live(stateCode, p) : null;
        if(tr && tr.counties && tr.counties[normFips]){
            var v = tr.counties[normFips];
            var tot = Object.values(v).reduce(function(sum, x){ return sum + x; }, 0);
            var uRate = (tr.undecided !== undefined) ? tr.undecided : 0.12;
            var res = {};
            Object.keys(v).forEach(function(k){ res[k] = tot ? (v[k] / tot) * 100 * (1 - uRate) : 0; });
            res.Undecided = uRate * 100;
            return res;
        }
        return state().nativeCountyPolls && state().nativeCountyPolls[normFips] || {};
    }
    ['getNationalPollingByParty','getTrueNationalPollingByParty','getStatePollingByParty','getTrueStatePollingByParty','getCountyPollingByParty'].forEach(function(name){var old=Utils[name];Utils[name]=function(arg){if(!active())return old.apply(this,arguments);if(name==='getCountyPollingByParty'){return getCountyPollShares(arg);}return pollMap(name.indexOf('State')>=0?arg:null);};});
    var oldRanked=Utils.buildCandidateRankedListHTML;Utils.buildCandidateRankedListHTML=function(pcts,previous,targetId){if(!active())return oldRanked.apply(this,arguments);return Campaign.mapMode==='general_preview'?generalPreviewRankedHTML(targetId):rankedHTML(pcts||{},previous,targetId);};
    var oldPartyColor=Utils.getPartyColor;Utils.getPartyColor=function(id){var a=active()&&PrimaryCampaign.actor(id);return a?a.color:oldPartyColor.apply(this,arguments);};
    var oldShiftGroup=shiftGroupSupport;
    shiftGroupSupport=function(group,id,amount){if(!active())return oldShiftGroup.apply(this,arguments);var a=PrimaryCampaign.actor(id)||(id===state().playerParty?player():null);if(!a)return;initCampaignGroupMomentum();var row=gameData.campaignGroupMomentum[group]||(gameData.campaignGroupMomentum[group]={});row[a.id]=clamp((row[a.id]||0)+amount,-25,25);Electorate.invalidate();};
    var oldGroupMomentum=addCampaignGroupMomentum;
    addCampaignGroupMomentum=function(group,id,amount){if(!active())return oldGroupMomentum.apply(this,arguments);shiftGroupSupport(group,id,amount);};
    var oldShareShift=Counties.applyVoteShareShift;Counties.applyVoteShareShift=function(votes,party,amount){if(!active())return oldShareShift.apply(this,arguments);var c=voteOwners.get(votes);if(!c){c=Object.values(Counties.countyData).find(function(row){return row.v===votes;});if(c)voteOwners.set(votes,c);}var a=PrimaryCampaign.actor(party)||aiActor||(party===state().playerParty?player():null);if(c&&a)shift(c,a.id,amount);};
    var oldMargin=Persuasion.applyMarginShift;Persuasion.applyMarginShift=function(c,delta){if(!active())return oldMargin.apply(this,arguments);shift(c,player().id,delta);};
    var oldRefreshAd=AdEngine.refresh;AdEngine.refresh=function(){if(aiActor){Electorate.invalidate();return;}var r=oldRefreshAd.apply(this,arguments);if(active())syncPlayer();return r;};
    var oldDeliver=AdEngine.deliver;AdEngine.deliver=function(ad,week){if(!active())return oldDeliver.apply(this,arguments);var previous=aiActor;aiActor=PrimaryCampaign.actor(ad.sponsorId);try{return oldDeliver.apply(this,arguments);}finally{aiActor=previous;}};
    var oldBuy=AdEngine.buy;AdEngine.buy=function(config){var r=oldBuy.apply(this,arguments);if(active()&&r.ok&&config.type==='attack')PrimaryNegotiations.recordAttack(config.sponsorId||player().id,config.targetId);return r;};
    function renderPrimaryDistrictButtons(stateCode){
        ['sp-districts', 'cv-districts'].forEach(function(cid){
            var container = el(cid);
            if (!container) return;
            container.innerHTML = '';
            container.classList.add('hidden');
        });
    }

    function getProjectedNominees(){
        var p = state();
        if(!p) return { D: null, R: null };
        var getTop = function(party) {
            var ps = p.parties[party];
            if(!ps) return null;
            if(ps.nomineeId) return PrimaryCampaign.actor(ps.nomineeId);
            var rost = PrimaryCampaign.roster(party);
            if(!rost.length) return null;
            return rost.slice().sort(function(a,b){
                var delA = ps.delegates[a.id] || 0, delB = ps.delegates[b.id] || 0;
                if(delA !== delB) return delB - delA;
                var poll = pollMap(null, party);
                return (poll[b.id] || 0) - (poll[a.id] || 0);
            })[0];
        };
        return { D: getTop('D'), R: getTop('R') };
    }

    function getStateGeneralPreview(stateCode){
        var noms = getProjectedNominees();
        var candD = noms.D, candR = noms.R;
        var candDName = candD ? candD.candidate.name : 'Democratic Nominee';
        var candRName = candR ? candR.candidate.name : 'Republican Nominee';
        var candDLast = candD ? Utils.getCandidateLastName(candD.id) : 'Democrat';
        var candRLast = candR ? Utils.getCandidateLastName(candR.id) : 'Republican';

        var sumD=0,sumR=0,sumU=0,total=0;
        Object.keys(Counties.countyData).forEach(function(id){
            var county=Counties.countyData[id];if(county.s!==stateCode)return;
            var gp=getCountyGeneralPreview(county);
            var weight=Math.max(1,(Number(county.regVoters)||Number(county.p)||1)*(Number(county.turnoutBase)||0.6));
            sumD+=gp.pctD*weight;sumR+=gp.pctR*weight;sumU+=gp.undPct*weight;total+=weight;
        });
        var pctD=total?sumD/total:45,pctR=total?sumR/total:45,undPct=total?sumU/total:10;
        var margin = pctD - pctR;

        var leaderName = margin >= 0 ? candDLast : candRLast;
        var party = margin >= 0 ? 'D' : 'R';
        var color = Utils.getMarginColor ? Utils.getMarginColor(Math.abs(margin), party) : (margin >= 0 ? '#00AEF3' : '#E81B23');

        return {
            margin: margin,
            party: party,
            color: color,
            leaderName: leaderName,
            pctD: pctD,
            pctR: pctR,
            undPct: undPct,
            candDName: candDName,
            candRName: candRName,
            candDLast: candDLast,
            candRLast: candRLast
        };
    }

    function getCountyGeneralPreview(county){
        var noms = getProjectedNominees();
        var candD = noms.D, candR = noms.R;
        var candDLast = candD ? Utils.getCandidateLastName(candD.id) : 'Dem';
        var candRLast = candR ? Utils.getCandidateLastName(candR.id) : 'GOP';

        var v = county.originalV || county.v || {};
        var tot = (v.D || 0) + (v.R || 0);
        var baseLean = tot > 0 ? ((v.D || 0) - (v.R || 0)) / tot : 0;

        var opD = candD && typeof Favorability !== 'undefined' ? Favorability.get(candD.id, county) : { net: 0 };
        var opR = candR && typeof Favorability !== 'undefined' ? Favorability.get(candR.id, county) : { net: 0 };
        var favDelta = (opD.net - opR.net) * 0.22;

        var curWeek = (state() && state().week) || 1;
        var undPct = Math.max(8, 20 - curWeek * 0.25);
        // The general-election baseline is a two-party county vote share, not
        // a primary poll. Favorability is only a bounded adjustment.
        var netMargin = clamp(baseLean * 100 + clamp(favDelta,-8,8),-90,90);
        var decidedPct = 100 - undPct;
        var pctD = clamp(50 + netMargin / 2, 5, 95) * (decidedPct / 100);
        var pctR = clamp(50 - netMargin / 2, 5, 95) * (decidedPct / 100);
        var margin = pctD - pctR;

        var leaderName = margin >= 0 ? candDLast : candRLast;
        var party = margin >= 0 ? 'D' : 'R';
        var color = Utils.getMarginColor ? Utils.getMarginColor(Math.abs(margin), party) : (margin >= 0 ? '#00AEF3' : '#E81B23');

        return {
            margin: margin,
            party: party,
            color: color,
            leaderName: leaderName,
            pctD: pctD,
            pctR: pctR,
            undPct: undPct,
            candDName: candD ? candD.candidate.name : 'Democrat',
            candRName: candR ? candR.candidate.name : 'Republican'
        };
    }

    function generalPreviewRankedHTML(target){
        var county=Counties.countyData[Counties.normalizeFips(String(target||''))],gp;
        if(county)gp=getCountyGeneralPreview(county);
        else if(STATES[target])gp=getStateGeneralPreview(target);
        else {
            var d=0,r=0,u=0,total=0;
            Object.keys(Counties.countyData).forEach(function(id){var c=Counties.countyData[id],x=getCountyGeneralPreview(c),w=Math.max(1,(Number(c.regVoters)||Number(c.p)||1)*(Number(c.turnoutBase)||0.6));d+=x.pctD*w;r+=x.pctR*w;u+=x.undPct*w;total+=w;});
            gp={pctD:total?d/total:45,pctR:total?r/total:45,undPct:total?u/total:10};
        }
        var noms=getProjectedNominees(),rows=[{a:noms.D,pct:gp.pctD,color:'#00aef3'},{a:noms.R,pct:gp.pctR,color:'#e81b23'}];
        rows.sort(function(a,b){return b.pct-a.pct;});
        return '<div class="cpl-list">'+rows.map(function(row){var name=row.a?row.a.candidate.name:'Nominee';var img=row.a?row.a.candidate.img:'images/scenario.jpg';return '<div class="cpl-row"><img class="cpl-avatar" src="'+esc(img||'images/scenario.jpg')+'" alt="" style="border-color:'+row.color+'"><div class="cpl-info"><div class="cpl-name">'+esc(name)+'</div><div class="cpl-bar-wrap"><div class="cpl-bar" style="width:'+row.pct.toFixed(1)+'%;background:'+row.color+'"></div></div></div><div class="cpl-pct-group"><span class="cpl-pct" style="color:'+row.color+'">'+row.pct.toFixed(1)+'%</span></div></div>';}).join('')+'</div><div class="cpl-undecided-row" style="display:flex;justify-content:flex-end;margin-top:8px;font-size:0.85rem;font-weight:700;color:#fbbf24;">Undecided: '+gp.undPct.toFixed(1)+'%</div>'+(!county?'<div class="primary-preview-note">Modeled head-to-head estimate</div>':'');
    }

    function colorGeneralPreview(){
        document.body.classList.add('primary-general-preview');
        var demEV = 0, repEV = 0;
        Object.keys(STATES).forEach(function(code){
            var path = el(code);
            if(!path) return;
            var gp = getStateGeneralPreview(code);
            path.style.fill = gp.color;
            var ev = (gameData.states[code] && gameData.states[code].ev) || 0;
            if (gp.margin >= 0) demEV += ev;
            else repEV += ev;
        });
        var scoreD = el('score-dem');
        var scoreR = el('score-rep');
        if (scoreD) scoreD.textContent = demEV;
        if (scoreR) scoreR.textContent = repEV;
        var label = document.querySelector('.hud-ev-label');
        if (label) label.textContent = 'PROJECTED GENERAL';
        var bar = el('ev-bar');
        if (bar) {
            var dPct = (demEV / 538) * 100;
            bar.style.background = 'linear-gradient(to right, #00AEF3 0%, #00AEF3 ' + dPct + '%, #E81B23 ' + dPct + '%, #E81B23 100%)';
        }
        var noms = getProjectedNominees();
        var dName = el('hud-dem-pres-name');
        var rName = el('hud-rep-pres-name');
        if (dName && noms.D) dName.textContent = Utils.getCandidateLastName(noms.D.id).toUpperCase();
        if (rName && noms.R) rName.textContent = Utils.getCandidateLastName(noms.R.id).toUpperCase();
        var dImg=el('hud-dem-pres-img'),rImg=el('hud-rep-pres-img');
        if(dImg && noms.D){dImg.hidden=false;dImg.src=noms.D.candidate.img||'images/scenario.jpg';}
        if(rImg && noms.R){rImg.hidden=false;rImg.src=noms.R.candidate.img||'images/scenario.jpg';}
    }

    var oldScore=Campaign.updateScore;Campaign.updateScore=function(){if(active()){if(Campaign.mapMode==='general_preview')return colorGeneralPreview();return updateScore();}return oldScore.apply(this,arguments);};
    var oldHUD=Campaign.updateHUD;Campaign.updateHUD=function(){var r=oldHUD.apply(this,arguments);installControls();if(active()){if(Campaign.mapMode==='general_preview')colorGeneralPreview();else{updateScore();var n=el('hud-national-poll');if(n)n.textContent=(pollMap()[player().id]||0).toFixed(1)+'%';}}return r;};
    var oldColor=Campaign.colorMap;Campaign.colorMap=function(){if(!active())return oldColor.apply(this,arguments);if(this.mapMode==='general_preview'){colorGeneralPreview();return;}if(this.mapMode!=='margin'&&this.mapMode!=='ev'&&this.mapMode!=='lean'&&this.mapMode!=='primary_elections')return oldColor.apply(this,arguments);var focused=getFocusedParty(),max=Math.max.apply(null,PrimaryCampaign.getContests(focused).map(function(c){return c.delegates;}));Object.keys(STATES).forEach(function(code){var path=el(code),c=contest(code,focused);if(!path)return;path.style.fill=Campaign.mapMode==='ev'?Campaign.getGoldScaleColor((c?c.delegates:0)/Math.max(1,max)):colorFor(c&&c.result?c.result.shares:pollMap(code,focused));});updateScore();};
    var oldSetMapMode=Campaign.setMapMode;Campaign.setMapMode=function(mode){var before=this.mapMode,result=oldSetMapMode.apply(this,arguments);if(active()&&before!==this.mapMode){if(gameData.selectedCounty)Counties.selectCounty(gameData.selectedCounty);else if(gameData.selectedState)this.clickState(gameData.selectedState);else this.clickNational();}return result;};
    var oldStateClick=Campaign.clickState;Campaign.clickState=function(code){
        var r=oldStateClick.apply(this,arguments);
        if(active()){
            gameData.selectedCounty=null;
            var focused=getFocusedParty(),c=contest(code,focused);
            el('sp-ev').textContent=Campaign.mapMode==='general_preview'?((gameData.states[code]&&gameData.states[code].ev)||0)+' Electoral Votes':(c?c.delegates:0)+' Delegates';
            if(code==='ME'||code==='NE'){
                renderPrimaryDistrictButtons(code);
            }else{
                renderPrimaryDistrictButtons('OTHER');
            }
            var earlyVote = el('primary-early-vote');
            if (earlyVote && Campaign.mapMode !== 'general_preview' && c && c.status === 'scheduled' && c.earlyBatches && c.earlyBatches.length) {
                earlyVote.innerHTML = '<div class="primary-early-vote-heading"><strong>Early voting</strong><span>' +
                    (c.earlyWeight * 100).toFixed(1) + '% cast</span></div>' +
                    '<div>Stage ' + c.earlyBatches.length + ' &middot; ' + Number(c.earlyCumulativeBallots || 0).toLocaleString() + ' ballots</div>';
                if (c.earlyPartyRegistration) {
                    var reg = c.earlyPartyRegistration;
                    earlyVote.innerHTML += '<div>Party registration: D ' + esc(reg.demPct) + '% &middot; R ' +
                        esc(reg.repPct) + '% &middot; Unaffiliated ' + esc(reg.unaffPct) + '%</div>';
                }
                earlyVote.hidden = false;
            }
        }
        return r;
    };
    var oldNationalClick=Campaign.clickNational;Campaign.clickNational=function(){var r=oldNationalClick.apply(this,arguments);if(active()){gameData.selectedCounty=null;var focused=getFocusedParty(),ps=state().parties[focused]||state().parties[state().playerParty];el('sp-name').textContent=Campaign.mapMode==='general_preview'?'General Election Preview':PARTIES[focused].name+' Primary';el('sp-ev').textContent=Campaign.mapMode==='general_preview'?'Modeled head-to-head':(ps?ps.majority:0)+' to Nominate';}return r;};
    var oldTooltip=Campaign.showTooltip;Campaign.showTooltip=function(e,code){
        if(!active())return oldTooltip.apply(this,arguments);
        var tip=el('map-tooltip');
        if(!tip)return;
        tip.style.display='block';
        tip.style.left=(e.clientX+15)+'px';
        tip.style.top=(e.clientY+15)+'px';
        
        if(Campaign.mapMode==='general_preview'){
            var gp = getStateGeneralPreview(code);
            tip.innerHTML = '<div class="tooltip-title">' + esc(STATES[code].name) + '</div>' +
                '<div class="tooltip-divider"></div>' +
                '<div class="tooltip-leader" style="color:' + gp.color + '; font-size: 1.05rem; font-weight: 800;">' + esc(gp.leaderName) + ' +' + Math.abs(gp.margin).toFixed(1) + '</div>' +
                '<div class="tooltip-sub" style="font-size: 0.78rem; color: #cbd5e1; margin-top: 4px;">' + STATES[code].ev + ' Electoral Votes · Early General Poll</div>' +
                '<div class="tooltip-stats" style="font-size: 0.72rem; color: #9ca3af; margin-top: 3px;">' + esc(gp.candDName) + ' ' + gp.pctD.toFixed(1) + '% · ' + esc(gp.candRName) + ' ' + gp.pctR.toFixed(1) + '% · Und ' + gp.undPct.toFixed(1) + '%</div>';
            return;
        }

        var focused = getFocusedParty(), c = contest(code, focused);
        var shares = (c && c.status === 'complete' && c.result && c.result.shares) || pollMap(code, focused);
        var roster = PrimaryCampaign.roster(focused,true);
        var sorted = roster.slice().sort(function(a,b){return (shares[b.id]||0)-(shares[a.id]||0);});
        var top1 = sorted[0], top2 = sorted[1];
        var margin = (top1 ? (shares[top1.id]||0) : 0) - (top2 ? (shares[top2.id]||0) : 0);
        var marginLabel = top1 ? (esc(top1.candidate.name) + ' +' + margin.toFixed(1)) : 'Tied';
        var topColor = top1 ? top1.color : '#888';

        tip.innerHTML = '<div class="tooltip-title">' + esc(STATES[code].name) + '</div>' +
            '<div class="tooltip-divider"></div>' +
            '<div class="tooltip-leader" style="color:' + topColor + '; font-size: 1.05rem; font-weight: 800;">' + marginLabel + '</div>' +
            '<div class="tooltip-sub" style="font-size: 0.78rem; color: #cbd5e1; margin-top: 4px;">' + esc(contestLabel(c, false)) + '</div>';
    };
    var oldCountyModeColor=Counties.getCountyMapModeColor;
    Counties.getCountyMapModeColor=function(c){if(active()){if(Campaign.mapMode==='general_preview')return getCountyGeneralPreview(c).color;if(Campaign.mapMode==='margin'||Campaign.mapMode==='ev'||Campaign.mapMode==='lean'||Campaign.mapMode==='primary_elections')return colorFor(Utils.getCountyPollingByParty(c));}return oldCountyModeColor.apply(this,arguments);};
    var oldCountyColor=Counties.colorCountyMap;Counties.colorCountyMap=function(){if(!active())return oldCountyColor.apply(this,arguments);var targetState=this.currentState;if(Campaign.mapMode==='general_preview'){Object.keys(this.countyData).forEach(function(id){var c=Counties.countyData[id];if(targetState&&c.s!==targetState)return;var path=el('c'+id.padStart(5,'0'))||el('c'+id)||(c.fips?el('c'+c.fips.padStart(5,'0')):null);if(!path)return;path.style.fill=getCountyGeneralPreview(c).color;});return;}Object.keys(this.countyData).forEach(function(id){var c=Counties.countyData[id];if(targetState&&c.s!==targetState)return;var path=el('c'+id.padStart(5,'0'))||el('c'+id)||(c.fips?el('c'+c.fips.padStart(5,'0')):null);if(!path)return;path.style.fill=(Campaign.mapMode==='margin'||Campaign.mapMode==='ev'||Campaign.mapMode==='lean'||Campaign.mapMode==='primary_elections')?colorFor(Utils.getCountyPollingByParty(c)):Counties.getCountyMapModeColor(c);});};
    var oldSelectCounty=Counties.selectCounty;Counties.selectCounty=function(id){var r=oldSelectCounty.apply(this,arguments);if(active()){var c=this.countyData[this.normalizeFips(id)];if(c){el('sp-ev').innerHTML=Utils.POPULATION_ICON + ' ' + (c.p || 0).toLocaleString();if(c.s==='ME'||c.s==='NE'){renderPrimaryDistrictButtons(c.s);}else{el('sp-districts').classList.add('hidden');}}}return r;};
    var oldCapture=Campaign.captureFrozenSnapshot;Campaign.captureFrozenSnapshot=function(){if(active()){gameData.frozenPollSnapshot=copy(state().nativePolls||{});return;}return oldCapture.apply(this,arguments);};
    var oldWeekDate=Polling._weekStartDate;Polling._weekStartDate=function(week){return active()?PrimaryRules.datePlus(PrimaryRules.startDate,Number(week||0)*7):oldWeekDate.apply(this,arguments);};
    var oldLastName=Utils.getCandidateLastName;Utils.getCandidateLastName=function(id){var a=active()&&PrimaryCampaign.actor(id);return a?a.candidate.name:oldLastName.apply(this,arguments);};
    var oldOpponent=Campaign.opponentTurn;Campaign.opponentTurn=function(){if(active())return;return oldOpponent.apply(this,arguments);};
    ['_applySpoilerEffect','processUndecidedVoters'].forEach(function(name){var old=Campaign[name];Campaign[name]=function(){if(active())return;return old.apply(this,arguments);};});
    var oldAIPolicy=PolicyManager.processAIPolicies;PolicyManager.processAIPolicies=function(){if(active())return;return oldAIPolicy.apply(this,arguments);};
    var oldDebates=Debates.checkDebateWeek;Debates.checkDebateWeek=function(){if(active())return;return oldDebates.apply(this,arguments);};
    var oldMomentum=Campaign.updateCampaignMomentum;Campaign.updateCampaignMomentum=function(){if(!active())return oldMomentum.apply(this,arguments);Persuasion.processWeeklyDecay();var poll=pollMap(),own=poll[player().id]||0,rival=Math.max.apply(null,Object.keys(poll).filter(function(id){return id!==player().id&&id!=='Undecided';}).map(function(id){return poll[id];}).concat(0));gameData.campaignMomentum=clamp((gameData.campaignMomentum||0)*MOMENTUM_CONSTANTS.DECAY+(own>rival?MOMENTUM_CONSTANTS.WEEKLY_GAIN:-MOMENTUM_CONSTANTS.WEEKLY_LOSS),-1,1);};
    var oldScandalTarget=Scandals.canTargetOpponent;Scandals.canTargetOpponent=function(id){if(active()){var a=PrimaryCampaign.actor(id);if(!a||a.id===player().id||a.party!==player().party||a.status==='suspended')return false;}return oldScandalTarget.apply(this,arguments);};
    var oldResearchWeek=Scandals.processWeeklyAllocations;Scandals.processWeeklyAllocations=function(){if(active()&&gameData.oppoResearchAllocations&&!this.canTargetOpponent(gameData.oppoResearchAllocations.targetParty))return;return oldResearchWeek.apply(this,arguments);};
    // Reuse the existing research modal and its costs/categories; targets are
    // candidates instead of a single opposing party ticket.
    var oldOpponentCandidate=Scandals.getOpponentCandidate;Scandals.getOpponentCandidate=function(id){if(active()){var a=PrimaryCampaign.actor(id);return a?a.candidate:null;}return oldOpponentCandidate.apply(this,arguments);};
    var oldResearchRender=OppoResearchUI.render;OppoResearchUI.render=function(){if(active()){var rivals=PrimaryCampaign.roster(state().playerParty).filter(function(a){return a.id!==player().id;});if(!rivals.some(function(a){return a.id===OppoResearchUI.tempTargetParty;}))this.tempTargetParty=rivals[0]&&rivals[0].id;}var r=oldResearchRender.apply(this,arguments);if(active()){var select=document.createElement('select');select.className='campaign-mode-select';select.setAttribute('aria-label','Primary research target');select.innerHTML=PrimaryCampaign.roster(state().playerParty).filter(function(a){return a.id!==player().id;}).map(function(a){return '<option value="'+esc(a.id)+'"'+(a.id===OppoResearchUI.tempTargetParty?' selected':'')+'>'+esc(a.candidate.name)+'</option>';}).join('');select.onchange=function(){OppoResearchUI.setTargetParty(this.value);};el('oppo-target-section').appendChild(select);}return r;};
    var oldScandal=Scandals.applyScandalEffects;Scandals.applyScandalEffects=function(s){if(!active())return oldScandal.apply(this,arguments);var a=PrimaryCampaign.actor(s.targetParty);if(!a)return;Favorability.change(a.id,s.favPenalty*200,{recognition:1});a.scandals.push({id:'native-'+state().week+'-'+a.scandals.length,label:s.description,severity:Math.abs(s.favPenalty)*4,remaining:s.weeksRemaining});PrimaryNegotiations.recordAttack(player().id,a.id);PrimaryCampaign.touch();};
    var oldMeet=Endorsers.meetEndorser;Endorsers.meetEndorser=function(id){
        if(!active())return oldMeet.apply(this,arguments);
        if(gameData.energy<1){Utils.showToast('Need 1 Energy to meet with an endorser.');return;}
        var code='National',e=this.db.national.find(function(x){return x.id===id;});
        if(!e)Object.keys(this.db.states).some(function(st){e=Endorsers.db.states[st].find(function(x){return x.id===id;});if(e){code=st;return true;}return false;});
        if(!e)return;
        if(Object.keys(state().actors).some(function(key){var a=state().actors[key];return a.status!=='suspended'&&e.name.toLowerCase().indexOf(a.candidate.name.toLowerCase())>=0;})){Utils.showToast('This person is running for president. Use candidate agreements instead.');return;}
        gameData.energy--;courtNativeEndorser(e,player(),code,5);syncPlayer();
        var assigned=state().endorserAssignments[id],message='Relationship with '+e.name+': '+endorserRelationship(e,player())+'.';
        if(assigned===player().id)message+=' Endorsed your campaign.';
        else if(!endorserEligible(e,player()))message+=' This endorser is not currently eligible to endorse you.';
        Utils.showToast(message);Campaign.updateHUD();if(app.openEndorsersModal)app.openEndorsersModal();
    };
    var oldGOTV=GroundOps.activateGOTV;GroundOps.activateGOTV=function(code){if(!active()){if(state()&&state().nativeCampaign){var remaining=(new Date('2028-11-07T12:00:00')-gameData.currentDate)/86400000;if(remaining<0||remaining>28){Utils.showToast('GOTV opens in the four weeks before Election Day.');return false;}}return oldGOTV.apply(this,arguments);}var c=contest(code),days=c?(new Date(c.date)-new Date(state().date))/86400000:-1;if(!c||c.status!=='scheduled'||days<0||days>28){Utils.showToast('GOTV opens in the four weeks before this state’s primary or caucus.');return false;}var week=gameData.currentWeek;gameData.currentWeek=Math.max(14,week);try{var result=oldGOTV.apply(this,arguments);if(result)gameData.groundOps.gotv[code].weekActivated=week;return result;}finally{gameData.currentWeek=week;}};
    var oldGOTVLift=GroundOps.getGOTVLift;GroundOps.getGOTVLift=function(code){if(active()){var c=contest(code);if(!c||c.status==='complete')return 0;}return oldGOTVLift.apply(this,arguments);};
    var oldTruth=MichiganModel.evaluateCountyTrueState;
    MichiganModel.evaluateCountyTrueState=function(c){
        if(!active())return oldTruth.apply(this,arguments);
        var t=live(c.s),votes=t.counties[c.fips]||{},total=Object.values(votes).reduce(function(n,v){return n+v;},0),shares={},enthusiasm={},attitudes={},registered=Number(c.regVoters)||Number(c.p)||0,decided=1-t.undecided;
        Object.keys(votes).forEach(function(id){var a=PrimaryCampaign.actor(id);shares[id]=total?votes[id]/total*decided:0;enthusiasm[id]=clamp(a.favorability+(a.unity-0.7)*0.15+a.momentum*0.01,0.1,0.95);attitudes[id]=Favorability.get(id,c).net/100;});
        var p=state();p.nativeCountyBaseline=p.nativeCountyBaseline||{};
        if(!p.nativeCountyBaseline[c.fips])p.nativeCountyBaseline[c.fips]=copy(shares);
        var trueVotes={};Object.keys(votes).forEach(function(id){trueVotes[id]=Math.round(votes[id]*decided);});trueVotes.Undecided=Math.round(total*t.undecided);
        return {isPrimary:true,fips:c.fips,stateCode:c.s,regVoters:registered,candidateChoiceShares:shares,baselineShares:p.nativeCountyBaseline[c.fips],candEnthusiasm:enthusiasm,candAttitudes:attitudes,turnoutRate:registered?total/registered:0,ballotsCast:Math.round(total),abstainCount:Math.max(0,Math.round(registered-total)),undecidedPct:t.undecided*100,trueVotes:trueVotes};
    };
    var oldPrediction=MichiganModel.getCountyPrediction;
    MichiganModel.getCountyPrediction=function(c){
        if(!active())return oldPrediction.apply(this,arguments);
        var race=contest(c.s);
        if(!race||race.status!=='complete')return oldPrediction.apply(this,arguments);
        var t=this.evaluateCountyTrueState(c),votes=t.trueVotes,total=Object.values(votes).reduce(function(n,v){return n+v;},0),shares={},ids=Object.keys(votes).filter(function(id){return id!=='Undecided';}).sort(function(a,b){return votes[b]-votes[a];});
        ids.forEach(function(id){shares[id]=total?100*votes[id]/total:0;});shares.Undecided=0;
        return {fips:c.fips,stateCode:c.s,isPredictiveModel:false,isFinal:true,predictedShares:shares,predictedVotes:votes,undecidedPct:0,leader:ids[0],margin:(shares[ids[0]]||0)-(shares[ids[1]]||0),regVoters:t.regVoters,predictedBallotsCast:t.ballotsCast,predictedTurnoutRate:t.turnoutRate,accuracy:1,accuracyLabel:'Final result',confidenceTier:'Final',maxErrorPct:0,trendSensitivity:1,trendSensitivityLabel:'100%'};
    };
    var oldCommission=MichiganModel.commissionInternalPoll;MichiganModel.commissionInternalPoll=function(code){var r=oldCommission.apply(this,arguments);if(active()&&r){syncPlayer();var rows=PrimaryCampaign.getPoll(state().playerParty,code);state().pollHistory.push({date:state().date,week:state().week,party:state().playerParty,state:code,internal:true,rows:copy(rows),undecided:rows.undecided,sample:1200,marginOfError:2.8,groups:copy(live(code).groups)});}return r;};
    var oldRegistration=MichiganModel.isRegistrationOpen;MichiganModel.isRegistrationOpen=function(code,party){if(!active())return oldRegistration.apply(this,arguments);var c=contest(code,party||state().playerParty),rule=this.VOTER_REGISTRATION_DEADLINES[code]||{};return !!c&&c.status==='scheduled'&&PrimaryIntegration.iso(gameData.currentDate)<=PrimaryRules.datePlus(c.date,rule.sameDay?0:-(rule.daysBefore||0));};
    var oldRegistrationInfo=MichiganModel.getStateRegistrationInfo;MichiganModel.getStateRegistrationInfo=function(code){if(!active())return oldRegistrationInfo.apply(this,arguments);var c=contest(code),rule=this.VOTER_REGISTRATION_DEADLINES[code]||{},deadline=c&&PrimaryRules.datePlus(c.date,rule.sameDay?0:-(rule.daysBefore||0)),days=deadline?Math.ceil((new Date(deadline+'T12:00:00')-gameData.currentDate)/86400000):0;return {isOpen:this.isRegistrationOpen(code),sameDay:!!rule.sameDay,daysBefore:rule.daysBefore||0,deadlineDate:deadline?new Date(deadline+'T12:00:00'):null,daysUntilDeadline:days,daysToDeadline:days,daysUntilElection:c?Math.ceil((new Date(c.date+'T12:00:00')-gameData.currentDate)/86400000):0,note:'Primary scenario uses the existing state registration window.',statute:rule.statute||'Scenario estimate'};};
    ['getCountyGrassrootsTotal','getStateGrassrootsTotal'].forEach(function(name){var original=MichiganModel[name];MichiganModel[name]=function(area,id){if(!active())return original.apply(this,arguments);id=id||this.activeGrassrootsViewCandidate;if(id==='player'||id===state().playerParty)id=player().id;var records=name==='getCountyGrassrootsTotal'?this.grassrootsTotals.byCounty[area.fips]:this.grassrootsTotals.byState[area];return records&&records[id]||0;};});
    var oldCountyStats = Counties.updateCountyViewStats;
    Counties.updateCountyViewStats = function () {
        if (!active()) return oldCountyStats.apply(this, arguments);
        var header = el('cv-stats');
        if (header && this.currentState) header.textContent = stateInfo(this.currentState);
        renderPrimaryDistrictButtons(this.currentState);
    };
    var oldRenderDistrictBoxes=Counties.renderDistrictBoxes;Counties.renderDistrictBoxes=function(stateCode,containerId){if(active()){renderPrimaryDistrictButtons(stateCode);return;}return oldRenderDistrictBoxes.apply(this,arguments);};
    var oldClickDistrict=Campaign.clickDistrict;Campaign.clickDistrict=function(stateCode,districtId){if(active()){if(stateCode!=='ME'&&stateCode!=='NE')return;if(gameData.selectedDistrict===districtId){gameData.selectedDistrict=null;document.querySelectorAll('.primary-empty-district-box').forEach(function(b){b.classList.remove('active');b.style.boxShadow='none';});if(typeof Counties!=='undefined')Counties.resetDistrictHighlighting();return;}gameData.selectedDistrict=districtId;document.querySelectorAll('.primary-empty-district-box').forEach(function(b){if(b.getAttribute('data-district')===districtId){b.classList.add('active');b.style.boxShadow='0 0 0 2px #eab308';}else{b.classList.remove('active');b.style.boxShadow='none';}});if(typeof Counties!=='undefined')Counties.highlightDistrictCounties(stateCode,districtId);return;}return oldClickDistrict.apply(this,arguments);};
    var oldCountyTurnout=Counties.getCountyTurnoutRateForMode;Counties.getCountyTurnoutRateForMode=function(c,mode){if(!active())return oldCountyTurnout.apply(this,arguments);var r=Electorate.countyResult(c),own=r.byParty[player().id]||0;return r.registered?(mode==='playerTurnout'?own:mode==='opponentTurnout'?r.total-own:r.total)/r.registered:0;};
    var oldStateTurnout=Campaign.getStateTurnoutIndex;Campaign.getStateTurnoutIndex=function(code,mode){if(!active())return oldStateTurnout.apply(this,arguments);var votes=0,registered=0;Object.values(Counties.countyData).forEach(function(c){if(c.s!==code)return;var r=Electorate.countyResult(c);registered+=r.registered;votes+=mode==='player'?(r.byParty[player().id]||0):mode==='opponent'?r.total-(r.byParty[player().id]||0):r.total;});return registered?clamp(votes/registered/0.5,0,1):0;};
    var oldFieldPanel = app.renderFieldPanel;
    app.renderFieldPanel = function() {
        oldFieldPanel.apply(this, arguments);
        var host = el('ground-ops-container');
        if (!active() || !host || host.hidden || ['D','R'].includes(player().party)) return;
        var code = Counties.countyData[gameData.selectedCounty].s;
        var access = document.createElement('button');
        access.type = 'button';
        access.className = 'ov-button';
        access.textContent = 'Ballot access · ' + Math.round(player().ballotAccess[code] || 0) + '%';
        access.onclick = function() {
            syncPlayer();
            var result = PrimaryCampaign.queueAction('ballotAccess', code, {intensity:1});
            if (result.ok) fromPrimary();
            Utils.showToast(result.ok ? 'Petition organizing queued for this week.' : result.error);
        };
        host.appendChild(access);
    };
    var oldDecay=Persuasion.processWeeklyDecay;Persuasion.processWeeklyDecay=function(){var r=oldDecay.apply(this,arguments);if(active()){Object.values(state().actors).forEach(function(a){Object.keys(a.nativeSupport||{}).forEach(function(id){a.nativeSupport[id]*=PERSUASION_CONSTANTS.PERSUASION_DECAY_WEEKLY||0.6;});});PrimaryCampaign.touch();}return r;};
    PrimaryUI.render=renderNominations;PrimaryUI.show=showCampaign;PrimaryUI.refresh=function(){if(active())refresh();else renderNominations();};
    var oldSerialize=SimulationState.serialize;SimulationState.serialize=function(){if(active())syncPlayer();var result=oldSerialize.apply(this,arguments);result.data.nativeEndorserState={relationships:copy(Endorsers.relationships),rallyCredits:copy(Endorsers.rallyCredits)};if(state())result.data.nativeMichiganState={grassrootsTotals:copy(MichiganModel.grassrootsTotals),stateIntelligence:copy(MichiganModel.stateIntelligence),partisanshipData:copy(MichiganModel.partisanshipData)};return result;};
    var oldRestore=SimulationState.restore;SimulationState.restore=function(s){invalidate();var r=oldRestore.apply(this,arguments);invalidate();voteOwners=new WeakMap();Object.values(Counties.countyData).forEach(function(c){voteOwners.set(c.v,c);});if(gameData.nativeEndorserState){Endorsers.relationships=copy(gameData.nativeEndorserState.relationships);Endorsers.rallyCredits=copy(gameData.nativeEndorserState.rallyCredits);}if(gameData.nativeMichiganState){Object.assign(MichiganModel,copy(gameData.nativeMichiganState));MichiganModel.predictionsCache={};Object.values(Counties.countyData).forEach(function(c){if(MichiganModel.partisanshipData&&MichiganModel.partisanshipData[c.fips])c.partisanship=MichiganModel.partisanshipData[c.fips];});}installControls();return r;};
    var oldContinue=PrimaryCampaign.continueAsNominee;PrimaryCampaign.continueAsNominee=function(){var r=oldContinue.apply(this,arguments);if(r.ok&&state().nativeCampaign){initializing=true;try{var previousField=gameData.groundOps;GroundOps.initGroundOps();if(previousField){gameData.groundOps.nodes=previousField.nodes;gameData.groundOps.coverage=previousField.coverage;gameData.groundOps.rivalCoverage=previousField.rivalCoverage;gameData.groundOps.rivalParties=previousField.rivalParties;gameData.groundOps.nodeCounts=previousField.nodeCounts;gameData.groundOps.lastOfficeWeek=previousField.lastOfficeWeek;gameData.groundOps.directives=previousField.directives;gameData.groundOps.bankedTurnout=previousField.bankedTurnout;}Endorsers.init();var a=player();if(a.nativeEndorsers){Endorsers.relationships=copy(a.nativeEndorsers.relationships);Endorsers.rallyCredits=copy(a.nativeEndorsers.rallyCredits);}Object.keys(STATES).forEach(function(code){var o=PrimaryCampaign.org(a,code);gameData.groundOps.offices[code].count=o.offices;gameData.groundOps.staffLevels[code]=o.staff;gameData.groundOps.volunteerPools[code]=o.volunteers;gameData.groundOps.voterFiles[code].quality=o.file;});gameData.pendingActions=[];gameData.oppoResearchAllocations=null;initInterestGroupTurnout();Object.values(Counties.countyData).forEach(function(c){if(c.turnout){c.turnout.player=1;c.turnout.thirdParty=0.7;}});}finally{initializing=false;}fromPrimary();publish();refresh();}return r;};
    var oldNationalOverview=app.renderNationalOverview;
    app.renderNationalOverview=function(){
        var result=oldNationalOverview.apply(this,arguments);if(!active())return result;
        var ps=state().parties[state().playerParty],popular=el('popular-vote-display'),delegates=el('electoral-projection-display'),upcoming=el('tossup-states-list');
        if(popular)popular.innerHTML=rankedHTML(pollMap());
        if(delegates)delegates.innerHTML='<p class="ov-note">'+ps.majority+' delegates to nominate · '+ps.totalDelegates+' total delegates</p>'+ps.roster.map(PrimaryCampaign.actor).sort(function(a,b){return (ps.delegates[b.id]||0)-(ps.delegates[a.id]||0);}).map(function(a){return '<p><strong style="color:'+a.color+'">'+esc(a.candidate.name)+'</strong> · '+(ps.delegates[a.id]||0)+' delegates</p>';}).join('');
        if(upcoming)upcoming.innerHTML=PrimaryCampaign.getContests(state().playerParty).filter(function(c){return c.status==='scheduled';}).slice(0,8).map(function(c){return '<p>'+esc(STATES[c.state]?STATES[c.state].name:c.state)+' · '+esc(c.date)+' · '+c.delegates+' delegates</p>';}).join('')||'<p>Voting is complete. Open Nominations to view the convention and ticket.</p>';
        [popular,delegates,upcoming].forEach(function(node,i){if(!node)return;var section=node.closest('.national-section'),heading=section&&section.querySelector('h2,h3,h4');if(heading){if(!heading.dataset.generalHeading)heading.dataset.generalHeading=heading.textContent;heading.textContent=['Primary popular vote','Delegate allocation','Upcoming contests'][i];}});
        return result;
    };
    // Restore the original headings when a general campaign opens the same UI.
    var nativeNationalOverview=app.renderNationalOverview;
    app.renderNationalOverview=function(){if(!active())document.querySelectorAll('[data-general-heading]').forEach(function(n){n.textContent=n.dataset.generalHeading;});return nativeNationalOverview.apply(this,arguments);};
    // Keep the full result object as well as the map's percentages. County
    // turnout/prediction views and save/resume must use the same final votes.
    var nativeCountyResult=Electorate.countyResult;
    Electorate.countyResult=function(county){
        if(!active()||!county)return nativeCountyResult.apply(this,arguments);
        var c=contest(county.s);if(!c||c.status!=='complete'||!c.result)return nativeCountyResult.apply(this,arguments);
        var p=state();p.nativeClosedCountyResults=p.nativeClosedCountyResults||{};
        if(!p.nativeClosedCountyResults[county.fips]){
            var result=copy(nativeCountyResult.apply(this,arguments)),votes=c.result.countyFirstPreferenceEstimates&&c.result.countyFirstPreferenceEstimates[county.fips];
            if(votes){result.byParty=copy(votes);result.total=Object.values(votes).reduce(function(n,v){return n+v;},0);result.rate=result.registered?result.total/result.registered:0;}
            p.nativeClosedCountyResults[county.fips]=result;
        }
        return copy(p.nativeClosedCountyResults[county.fips]);
    };
    return {active:active,initialize:initialize,syncPlayer:syncPlayer,fromPrimary:fromPrimary,installControls:installControls,campaignScore:campaignScore,turnoutMultiplier:turnoutMultiplier,voterResponse:voterResponse,groupBase:groupBase,undecided:undecided,nextWeek:nextWeek,planActor:planActor,enterGeneral:enterGeneral,showCampaign:showCampaign,openNominations:openNominations,renderNominations:renderNominations,refresh:refresh,publish:publish,getFocusedParty:getFocusedParty,setFocusedParty:setFocusedParty,endorserRelationship:endorserRelationship,endorserEligible:endorserEligible,courtNativeEndorser:courtNativeEndorser,reviewEndorsers:reviewEndorsers,projectStateDelegates:projectStateDelegates,rankedHTML:rankedHTML,pollMap:pollMap,live:live,updatePartyPollSnapshot:updatePartyPollSnapshot,colorFor:colorFor,getStateGeneralPreview:getStateGeneralPreview,getCountyGeneralPreview:getCountyGeneralPreview,colorGeneralPreview:colorGeneralPreview,renderPrimaryDistrictButtons:renderPrimaryDistrictButtons};
}());

if (typeof window !== 'undefined') {
    window.PrimaryNative = PrimaryNative;
}
