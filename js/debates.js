/* ============================================
   DECISION 2028 - DEBATE MECHANICS (v2)
   ============================================ */

var Debates = {
    SCHEDULE: [
        { week: 12, type: 'presidential', label: 'Presidential Debate #1' },
        { week: 13, type: 'vp', label: 'Vice Presidential Debate' },
        { week: 14, type: 'presidential', label: 'Presidential Debate #2' },
        { week: 16, type: 'presidential', label: 'Presidential Debate #3' }
    ],

    debatesHeld: [],

    getCurrentWeekNumber: function() {
        var start = new Date('2028-07-04');
        var diff = gameData.currentDate.getTime() - start.getTime();
        return Math.floor(diff / (7 * 24 * 60 * 60 * 1000));
    },

    checkDebateWeek: function() {
        var weekNum = this.getCurrentWeekNumber();

        for (var i = 0; i < this.SCHEDULE.length; i++) {
            var debate = this.SCHEDULE[i];
            if (debate.week === weekNum && this.debatesHeld.indexOf(debate.week) === -1) {
                this.debatesHeld.push(debate.week);

                Utils.addLog('🎤 ' + debate.label + ' is happening this week!');
                Utils.showToast('🎤 ' + debate.label + '!');

                if (debate.type === 'presidential') {
                    this.resolvePresidentialDebate(debate);
                } else if (debate.type === 'vp') {
                    this.resolveVPDebate(debate);
                }
                return;
            }
        }
    },

    resolvePresidentialDebate: function(debateInfo) {
        var debateIssues = this._pickDebateIssues(3);
        var playerScore = this.calculateDebateScore(gameData.candidate, true, false, null, debateIssues);

        // Calculate opponent scores
        var opponents = [];
        if (gameData.selectedParty !== 'D' && gameData.demTicket && gameData.demTicket.pres) {
            opponents.push({ cand: gameData.demTicket.pres, party: 'D', ticket: gameData.demTicket });
        }
        if (gameData.selectedParty !== 'R' && gameData.repTicket && gameData.repTicket.pres) {
            opponents.push({ cand: gameData.repTicket.pres, party: 'R', ticket: gameData.repTicket });
        }

        var playerQualified=true;
        // Check third-party qualification (need >= 15% national polling)
        if (Utils.isThirdParty(gameData.selectedParty)) {
            var tpPoll = this.getThirdPartyNationalPoll(gameData.selectedParty);
            if (tpPoll < 15) {
                Utils.addLog('❌ ' + gameData.candidate.name + ' did not qualify for the debate (need 15% national polling, have ' + tpPoll.toFixed(1) + '%)');
                Utils.showToast('Did not qualify for debate');
                playerQualified=false;
            }
        }

        Object.keys(gameData.thirdTickets||{}).forEach(function(party){var ticket=gameData.thirdTickets[party];if(party!==gameData.selectedParty&&ticket&&ticket.pres&&Debates.getThirdPartyNationalPoll(party)>=15)opponents.push({cand:ticket.pres,party:party,ticket:ticket});});
        var entries=playerQualified?[{candidate:gameData.candidate,score:playerScore}]:[];
        var bestOpponentScore = -Infinity;
        var bestOpponent = null;
        for (var i = 0; i < opponents.length; i++) {
            var oppScore = this.calculateDebateScore(opponents[i].cand, false, false, opponents[i].ticket, debateIssues);
            entries.push({candidate:opponents[i].cand,score:oppScore});
            if (oppScore > bestOpponentScore) {
                bestOpponentScore = oppScore;
                bestOpponent = opponents[i];
            }
        }

        if (!bestOpponent || entries.length<2) return;
        this.recordResult(debateInfo, entries, debateIssues);
        if(!playerQualified){Utils.addLog(debateInfo.label+' concluded without '+gameData.candidate.name+'.');return;}

        var outcome = this.getDebateOutcome(playerScore, bestOpponentScore);

        Utils.addLog('🎤 ' + debateInfo.label + ' Result: ' + this.getDebateResultDescription(outcome));
        Utils.addLog('   Topics: ' + debateIssues.map(function(i) { return i.name; }).join(', '));
        Utils.addLog('   Score: ' + playerScore.toFixed(1) + ' vs ' + bestOpponentScore.toFixed(1));

        this.applyDebateEffects(outcome, 'presidential', debateIssues);

        // Consume debate prep buff
        gameData.debatePrepBuff = false;

        // Clear AI debate prep
        for (var party in gameData.thirdTickets) {
            var t = gameData.thirdTickets[party];
            if (t) { t._aiDebatePrepped = false; t._aiDebateSkillBuff = 0; }
        }
        if (gameData.demTicket) { gameData.demTicket._aiDebatePrepped = false; gameData.demTicket._aiDebateSkillBuff = 0; }
        if (gameData.repTicket) { gameData.repTicket._aiDebatePrepped = false; gameData.repTicket._aiDebateSkillBuff = 0; }
    },

    resolveVPDebate: function(debateInfo) {
        if (!gameData.vp) return;

        var debateIssues = this._pickDebateIssues(3);
        var playerVPScore = this.calculateDebateScore(gameData.vp, true, true, null, debateIssues);

        // Find opponent VP
        var opponentVP = null;
        var opponentTicket = null;
        if (gameData.selectedParty !== 'D' && gameData.demTicket && gameData.demTicket.vp) {
            opponentVP = gameData.demTicket.vp;
            opponentTicket = gameData.demTicket;
        } else if (gameData.selectedParty !== 'R' && gameData.repTicket && gameData.repTicket.vp) {
            opponentVP = gameData.repTicket.vp;
            opponentTicket = gameData.repTicket;
        }

        if (!opponentVP) return;

        var opponentVPScore = this.calculateDebateScore(opponentVP, false, true, opponentTicket, debateIssues);
        var outcome = this.getDebateOutcome(playerVPScore, opponentVPScore);
        this.recordResult(debateInfo, [{candidate:gameData.vp,score:playerVPScore},{candidate:opponentVP,score:opponentVPScore}], debateIssues);

        Utils.addLog('🎤 ' + debateInfo.label + ' Result: ' + this.getDebateResultDescription(outcome));
        Utils.addLog('   ' + gameData.vp.name + ': ' + playerVPScore.toFixed(1) + ' vs ' + opponentVP.name + ': ' + opponentVPScore.toFixed(1));

        // VP debate has reduced effects — only affects VP regions
        this.applyDebateEffects(outcome, 'vp', debateIssues);
    },

    calculateDebateScore: function(candidate, isPlayer, isVP, ticket, topics) {
        if (!candidate) return 0;

        var skill = candidate.debateSkill || 5;

        // AI debate prep bonus
        if (!isPlayer && ticket && ticket._aiDebateSkillBuff) {
            skill = Math.min(10, skill + ticket._aiDebateSkillBuff);
        }

        // Player debate prep bonus
        var prepBonus = 1.0;
        if (isPlayer && gameData.debatePrepBuff) {
            prepBonus = 1.15;
            skill = Math.min(10, skill + 1);
        }

        // VP synergy: if VP has higher debate skill, ticket gets +1
        if (!isVP && isPlayer && gameData.vp && gameData.vp.debateSkill > candidate.debateSkill) {
            skill = Math.min(10, skill + 1);
        }

        var score = skill * prepBonus;

        // Favorability modifier
        if (isPlayer) {
            score += (Campaign.getFavorability() - 0.5) * 3.0;
        } else {
            score += 0; // Opponent favorability neutral at 0.5
        }

        // Issue position score — 3 random issues
        var issues = topics || this._pickDebateIssues(3);
        if (isPlayer && gameData.debatePrepBuff && issues.some(function(i){return i.id===(gameData.debateFocus||'economy');})) score += 1;
        var positionScore = 0;
        var candidatePositions = (IssueModel.candidate(candidate.id) || candidate).issuePositions || {};
        for (var i = 0; i < issues.length; i++) {
            var pos = candidatePositions[issues[i].id] || 0;
            positionScore += Math.abs(pos) * 0.3; // Strength of position matters
        }
        score += positionScore;

        // Random variance (debate performance uncertainty)
        score += (Math.random() - 0.5) * 2;

        return score;
    },

    getDebateOutcome: function(playerScore, opponentScore) {
        var advantage = playerScore - opponentScore;

        if (advantage > 4) return 'win';
        if (advantage > 1) return 'narrow_win';
        if (advantage >= -1) return 'draw';
        if (advantage >= -4) return 'narrow_loss';
        return 'loss';
    },

    applyDebateEffects: function(outcome, debateType, debateIssues) {
        var effects = {
            win:         { playerFav: 0.04, oppFav: -0.02, momentum: 0.12, countyShift: 0.003 },
            narrow_win:  { playerFav: 0.02, oppFav: 0,     momentum: 0.06, countyShift: 0.0015 },
            draw:        { playerFav: 0,    oppFav: 0,     momentum: 0,    countyShift: 0 },
            narrow_loss: { playerFav: -0.02, oppFav: 0,    momentum: -0.06, countyShift: -0.0015 },
            loss:        { playerFav: -0.04, oppFav: 0.02, momentum: -0.12, countyShift: -0.003 }
        };

        var e = effects[outcome] || effects.draw;
        var scale = debateType === 'vp' ? 0.5 : 1.0; // VP debate has half effect

        if (e.playerFav !== 0) {
            Campaign.adjustFavorability(e.playerFav * scale, 'Debate performance: ' + this.getDebateResultDescription(outcome));
        }

        gameData.campaignMomentum = Math.max(-1, Math.min(1,
            gameData.campaignMomentum + e.momentum * scale));

        // County-level effects
        if (e.countyShift !== 0) {
            this.applyCountyDebateEffects(e.countyShift * scale, debateIssues, debateType);
        }
    },

    applyCountyDebateEffects: function(shiftPct, debateIssues, debateType) {
        if (typeof Counties === 'undefined' || !Counties.countyData) return;

        var playerParty = gameData.selectedParty;
        var vpHomeState = gameData.vp ? gameData.vp.homeState : null;
        var vpSpillover = gameData.vp ? (gameData.vp.regionalSpillover || []) : [];

        for (var fips in Counties.countyData) {
            var county = Counties.countyData[fips];
            if (!county || !county.v) continue;

            var localShift = shiftPct;

            // VP debate only affects VP regions
            if (debateType === 'vp') {
                var paddedFips = fips.padStart(5, '0');
                var stateFips = paddedFips.substring(0, 2);
                var inVPRegion = false;

                if (vpHomeState) {
                    var vpStateFips = STATES[vpHomeState] ? STATES[vpHomeState].fips : null;
                    if (stateFips === vpStateFips) inVPRegion = true;
                }
                for (var si = 0; si < vpSpillover.length; si++) {
                    var spillFips = STATES[vpSpillover[si]] ? STATES[vpSpillover[si]].fips : null;
                    if (stateFips === spillFips) inVPRegion = true;
                }
                if (!inVPRegion) continue;
            }

            // 2x multiplier in states where debate issues have high importance
            // (simplified: check if state has high interest group alignment)

            if (playerParty === 'D') {
                county.v.D = Math.min(100, Math.max(0, county.v.D + localShift));
                county.v.R = Math.min(100, Math.max(0, county.v.R - localShift));
            } else if (playerParty === 'R') {
                county.v.R = Math.min(100, Math.max(0, county.v.R + localShift));
                county.v.D = Math.min(100, Math.max(0, county.v.D - localShift));
            } else {
                var thirdShift = localShift * 0.55;
                if (county.v[playerParty] !== undefined) {
                    county.v[playerParty] = Math.min(35, Math.max(0, county.v[playerParty] + thirdShift));
                }
            }
        }

        // Update state margins
        for (var code in gameData.states) {
            Counties.updateStateFromCounties(code);
        }
    },

    getThirdPartyNationalPoll: function(party) {
        if (typeof Counties === 'undefined' || !Counties.countyData) return 0;
        var totalPop = 0;
        var totalVoteShare = 0;
        for (var fips in Counties.countyData) {
            var county = Counties.countyData[fips];
            if (!county || !county.v || county.v[party] === undefined) continue;
            var pop = county.p || 0;
            totalPop += pop;
            totalVoteShare += pop * county.v[party];
        }
        return totalPop > 0 ? totalVoteShare / totalPop : 0;
    },

    getDebateResultDescription: function(outcome) {
        var descriptions = {
            win: '🏆 Decisive Victory',
            narrow_win: '📈 Narrow Win',
            draw: '🤝 Draw',
            narrow_loss: '📉 Narrow Loss',
            loss: '❌ Decisive Defeat'
        };
        return descriptions[outcome] || 'Unknown';
    },

    _pickDebateIssues: function(count) {
        var issueSource = (typeof CORE_ISSUES !== 'undefined') ? CORE_ISSUES : ISSUES;
        var shuffled = Utils.shuffleArray(issueSource.slice());
        return shuffled.slice(0, count);
    }
};

// Projected scenario dates, not officially announced debates.
Debates.PRIMARY_SCHEDULE=[{date:'2027-10-20',party:'D'},{date:'2027-11-03',party:'R'},{date:'2027-12-08',party:'D'},{date:'2027-12-15',party:'R'},{date:'2028-01-12',party:'D'},{date:'2028-01-19',party:'R'},{date:'2028-02-16',party:'D'},{date:'2028-02-23',party:'R'},{date:'2028-03-15',party:'D'},{date:'2028-03-22',party:'R'}];
Debates.upcoming=function(){
    var date=gameData.currentDate instanceof Date?gameData.currentDate:new Date(gameData.currentDate),day=isFinite(date.getTime())?date.toISOString().slice(0,10):'2027-09-06';
    if(typeof PrimaryNative!=='undefined'&&PrimaryNative.active()){var party=gameData.primary.playerParty;return this.PRIMARY_SCHEDULE.filter(function(d){return d.party===party&&d.date>day;}).map(function(d){return {date:d.date,label:(d.party==='D'?'Democratic':'Republican')+' primary debate'};});}
    var start=new Date('2028-07-04T12:00:00');return this.SCHEDULE.map(function(d){var x=new Date(start.getTime()+d.week*604800000);return {date:x.toISOString().slice(0,10),label:d.label};}).filter(function(d){return d.date>day;});
};
Debates.openPrep=function(){
    var modal=document.getElementById('debate-prep-panel');if(!modal){modal=document.createElement('div');modal.id='debate-prep-panel';modal.className='modal hidden';document.body.appendChild(modal);}
    var issues=typeof CORE_ISSUES!=='undefined'?CORE_ISSUES:[],selected=gameData.debateFocus||'economy';
    var options=issues.map(function(i){return '<option value="'+i.id+'"'+(i.id===selected?' selected':'')+'>'+i.name+'</option>';}).join('');
    var dates=this.upcoming().slice(0,5).map(function(d){return '<li><strong>'+d.date+'</strong> — '+d.label+'</li>';}).join('')||'<li>No remaining scheduled debates.</li>';
    modal.innerHTML='<div class="debate-panel" role="dialog" aria-modal="true" aria-labelledby="debate-panel-title"><button class="debate-close" aria-label="Close debate preparation" onclick="Debates.closePrep()">&times;</button><p class="debate-kicker">CAMPAIGN STRATEGY</p><h2 id="debate-panel-title">Debate preparation</h2><p>Choose a focus for your next debate. It stays in place until you change it. Preparation improves your performance, with an extra benefit if your focus is discussed.</p><label for="debate-focus">Preparation focus</label><select id="debate-focus" onchange="Debates.setFocus(this.value)">'+options+'</select><p>Preparation: '+(gameData.debatePrepBuff?'Ready for the next debate':'Not yet completed')+'</p><button class="debate-session" onclick="Debates.queuePrep()">Queue prep session · 2 energy</button><h3>Upcoming debates</h3><p class="debate-note">Scenario schedule; dates are projections.</p><ul>'+dates+'</ul></div>';modal.classList.remove('hidden');
};
Debates.closePrep=function(){var modal=document.getElementById('debate-prep-panel');if(modal)modal.classList.add('hidden');};
Debates.setFocus=function(id){gameData.debateFocus=id;};
Debates.queuePrep=function(){
    if(gameData.energy<2)return Utils.showToast('Need 2 energy for debate prep!');
    if(gameData.debatePrepBuff||(gameData.pendingActions||[]).some(function(a){return a.type==='DEBATE_PREP';}))return Utils.showToast('A prep session is already ready or queued.');
    if(Persuasion.queueAction({type:'DEBATE_PREP',state:gameData.selectedState,cost:{funds:0,energy:2}})){Utils.addLog('Debate preparation queued, focusing on '+(gameData.debateFocus||'economy')+'.');this.closePrep();Utils.showToast('Debate prep queued');}
};
Debates.recordResult=function(info,entries,topics){
    if(!entries.length)return;var max=Math.max.apply(null,entries.map(function(e){return e.score;})),weights=entries.map(function(e){return Math.exp((e.score-max)/2);}),total=weights.reduce(function(a,b){return a+b;},0);
    var rows=entries.map(function(e,i){return {id:e.candidate.id,name:e.candidate.name,score:e.score,poll:100*weights[i]/total};}).sort(function(a,b){return b.poll-a.poll;});
    var record={date:info.date||gameData.currentDate.toISOString().slice(0,10),week:info.week===undefined?gameData.currentWeek:info.week,label:info.label,results:rows,topics:(topics||[]).map(function(i){return i.name;})};gameData.debateResults=gameData.debateResults||[];gameData.debateResults.push(record);
    if(typeof Favorability!=='undefined')rows.forEach(function(row){var delta=(row.poll-100/rows.length)*0.025;Favorability.change(row.id,delta,{recognition:1.2,impression:delta>0.1?'positive':delta< -0.1?'negative':'neutral'});});
};
