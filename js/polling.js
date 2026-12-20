/* ============================================
   DECISION 2028 - REALISTIC POLLING SYSTEM
   ============================================ */

var Polling = {
    // Competitiveness and attention tiers for realistic state polling frequency
    stateTiers: {
        // Tier 1: Core Battlegrounds (Polled constantly by national and state series)
        'PA': 1, 'MI': 1, 'WI': 1, 'GA': 1, 'NC': 1, 'AZ': 1, 'NV': 1,
        // Tier 2: Secondary / Lean Battlegrounds & High-Stakes Reach States
        'FL': 2, 'TX': 2, 'OH': 2, 'VA': 2, 'NH': 2, 'MN': 2, 'NM': 2,
        // Tier 3: Populous & Mid-Tier Safe States (Polled occasionally)
        'CA': 3, 'NY': 3, 'IL': 3, 'NJ': 3, 'WA': 3, 'CO': 3, 'SC': 3, 'TN': 3,
        'IN': 3, 'MO': 3, 'MD': 3, 'CT': 3, 'OR': 3, 'IA': 3, 'KS': 3, 'KY': 3,
        'LA': 3, 'AL': 3, 'OK': 3, 'UT': 3,
        // Tier 4: Small Safe / Deep Red & Deep Blue States (Sparse polling)
        'WY': 4, 'VT': 4, 'ND': 4, 'SD': 4, 'ID': 4, 'WV': 4, 'MS': 4, 'AR': 4,
        'NE': 4, 'ME': 4, 'MT': 4, 'DE': 4, 'RI': 4, 'HI': 4, 'AK': 4, 'DC': 4
    },

    init: function(forceReset) {
        if (!gameData.pollingHistory || forceReset || Object.keys(gameData.pollingHistory).length === 0) {
            gameData.pollingHistory = {};
            gameData.pollingAverages = {};
            gameData.weeklyAverageHistory = {};
            gameData.pollingGeneratedWeeks = [-1, 0];
            this.initBaseline();
        } else {
            // Older saves may contain poll history but no weekly snapshots.
            // Restore all containers so a no-new-poll week still has a chart point.
            gameData.pollingAverages = gameData.pollingAverages || {};
            gameData.weeklyAverageHistory = gameData.weeklyAverageHistory || {};
            gameData.pollingGeneratedWeeks = gameData.pollingGeneratedWeeks || [-1, 0];
            for (var stateCode in STATES) {
                gameData.pollingHistory[stateCode] = gameData.pollingHistory[stateCode] || [];
                gameData.pollingAverages[stateCode] = gameData.pollingAverages[stateCode] || null;
                gameData.weeklyAverageHistory[stateCode] = gameData.weeklyAverageHistory[stateCode] || [];
            }
            gameData.pollingHistory.USA = gameData.pollingHistory.USA || [];
            gameData.pollingAverages.USA = gameData.pollingAverages.USA || null;
            gameData.weeklyAverageHistory.USA = gameData.weeklyAverageHistory.USA || [];
        }
    },
    
    initBaseline: function() {
        var isPrimary = (typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active()) ||
                        (typeof PrimaryCampaign !== 'undefined' && PrimaryCampaign.state && PrimaryCampaign.state() && PrimaryCampaign.state().phase === 'primary');

        // Ensure state fundamentals prior is synced with starting candidate baseline
        if (typeof updateStateFundamentals === 'function') {
            updateStateFundamentals();
        }

        // Initialize history containers
        for (var stateCode in STATES) {
            gameData.pollingHistory[stateCode] = [];
            gameData.pollingAverages[stateCode] = null;
            gameData.weeklyAverageHistory[stateCode] = [];
        }
        gameData.pollingHistory['USA'] = [];
        gameData.pollingAverages['USA'] = null;
        gameData.weeklyAverageHistory['USA'] = [];

        var preWeeks = [-1, 0];
        gameData.pollingGeneratedWeeks = [-1, 0];

        if (isPrimary) {
            var pState = PrimaryCampaign.state();
            var parties = (pState && pState.parties) ? Object.keys(pState.parties) : ['D', 'R'];

            // Simulate pre-campaign and launch weeks for primary
            for (var wi = 0; wi < preWeeks.length; wi++) {
                var simWeek = preWeeks[wi];
                this.generatePrimaryPollsForWeek(simWeek, false);
                this.calculatePrimaryAveragesForWeek(simWeek);
            }

            // Fallback baseline for EVERY state and national target so no state starts empty
            var allTargets = ['USA'].concat(Object.keys(STATES));
            for (var pIdx = 0; pIdx < parties.length; pIdx++) {
                var party = parties[pIdx];
                var roster = PrimaryCampaign.roster(party, true);
                if (!roster.length) continue;

                for (var ti = 0; ti < allTargets.length; ti++) {
                    var target = allTargets[ti];
                    var isNat = (target === 'USA');
                    var targetPolls = gameData.pollingHistory[target] || [];
                    var hasPartyPoll = targetPolls.some(function(p){ return p.party === party; });

                    if (!hasPartyPoll) {
                        var trueDist = (typeof PrimaryNative !== 'undefined') ? PrimaryNative.live(isNat ? null : target, party) : null;
                        if (trueDist) {
                            var baselinePollster = { name: "State Survey", rating: 3.5, frequency: 30 };
                            var sampleSize = isNat ? (1200 + Math.floor(Math.random() * 400)) : (550 + Math.floor(Math.random() * 300));
                            var pollShares = this.simulatePrimaryPollShares(trueDist, party, baselinePollster, target, sampleSize, 'RV');

                            gameData.pollingHistory[target] = gameData.pollingHistory[target] || [];
                            gameData.pollingHistory[target].push({
                                week: 0,
                                date: this._randomDateInWeek(0),
                                pollster: isNat ? "National Baseline Consensus" : (STATES[target] ? STATES[target].name + " Baseline Poll" : "State Baseline Poll"),
                                pollsterRating: 3.5,
                                sampleSize: sampleSize,
                                sampleType: 'RV',
                                lvModel: 'Registered Voters',
                                party: party,
                                poll: pollShares,
                                isNational: isNat
                            });
                        }
                    }
                }
            }

            // Finalize Week 0 averages snapshot
            this.calculatePrimaryAveragesForWeek(0);
            return;
        }

        // --- General Election Baseline ---
        for (var wi = 0; wi < preWeeks.length; wi++) {
            var simWeek = preWeeks[wi];
            this.generatePollsForWeek(simWeek, false);
            this.calculateAveragesForWeek(simWeek);
        }

        // Fallback generic baseline if any state somehow received zero polls
        for (var sc in STATES) {
            if (!gameData.pollingHistory[sc] || gameData.pollingHistory[sc].length === 0) {
                var trueStatePct = Utils.getTrueStatePollingByParty(sc);
                if (trueStatePct) {
                    gameData.pollingHistory[sc].push({
                        week: 0,
                        date: this._randomDateInWeek(0),
                        pollster: "Baseline Consensus",
                        sampleSize: 800 + Math.floor(Math.random() * 400),
                        poll: trueStatePct,
                        isNational: false
                    });
                }
            }
        }
        if (!gameData.pollingHistory['USA'] || gameData.pollingHistory['USA'].length === 0) {
            var trueNatPct = Utils.getTrueNationalPollingByParty();
            if (trueNatPct) {
                gameData.pollingHistory['USA'].push({
                    week: 0,
                    date: this._randomDateInWeek(0),
                    pollster: "Baseline Consensus",
                    sampleSize: 1500 + Math.floor(Math.random() * 500),
                    poll: trueNatPct,
                    isNational: true
                });
            }
        }
        
        // Finalize Week 0 polling average snapshot
        this.calculateAveragesForWeek(0);
    },
    
    _campaignStartDate: function () {
        var raw = (typeof gameData !== 'undefined') ? gameData.campaignStart : null;
        if (raw instanceof Date && isFinite(raw.getTime())) return new Date(raw.getTime());
        if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
            var parts = raw.split('-').map(Number);
            return new Date(parts[0], parts[1] - 1, parts[2]);
        }
        var parsed = raw ? new Date(raw) : null;
        return parsed && isFinite(parsed.getTime()) ? parsed : new Date(2028, 6, 4);
    },

    // Returns a random release date string for a given week index. Chart
    // snapshots use _weekStartDate below, never this random release date.
    _randomDateInWeek: function(week) {
        var start = this._campaignStartDate();
        var weekMs = week * 7 * 24 * 60 * 60 * 1000;
        var dayOffset = Math.floor(Math.random() * 6);
        // A weekly publication is available on the simulation date. Date its
        // component surveys within the preceding week, not in the future.
        var d = new Date(start.getTime() + weekMs + (dayOffset - 6) * 24 * 60 * 60 * 1000);
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return months[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
    },

    lastPolledLabel: function(target, party) {
        var county = typeof Counties !== 'undefined' && Counties.countyData && Counties.countyData[Counties.normalizeFips(String(target || ''))];
        if(county) target=county.s;
        target = target || 'USA';
        var records=(gameData.pollingHistory && gameData.pollingHistory[target]) || [];
        var now=gameData.currentDate instanceof Date ? gameData.currentDate : new Date(gameData.currentDate);
        var cutoff=isNaN(now.getTime()) ? Infinity : new Date(now.getFullYear(),now.getMonth(),now.getDate(),23,59,59).getTime();
        var last=0;
        records.forEach(function(poll){
            if(party ? poll.party!==party : !!poll.party) return;
            var when=new Date(poll.date).getTime();
            if(isFinite(when) && when<=cutoff && when>last)last=when;
        });
        var prefix=county?'State last polled':'Last polled';
        if(!last)return county?'No state poll yet':'No polls yet';
        var date=new Date(last);
        return prefix+' on '+(date.getMonth()+1)+'/'+date.getDate();
    },

    // Every chart snapshot is dated to the first day of its simulation week.
    // Individual survey release dates remain independent and can fall later
    // in the week, which keeps the poll list useful without moving chart dots.
    _weekStartDate: function(week) {
        var start = this._campaignStartDate();
        var d = new Date(start.getTime() + Number(week || 0) * 7 * 24 * 60 * 60 * 1000);
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return months[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
    },
    
    generateWeeklyPolls: function() {
        this.init(); // Ensure initialized
        var currentWeek = Number(gameData.currentWeek);
        if (!isFinite(currentWeek)) currentWeek = 0;
        this.ensureWeeklyHistoryThrough(currentWeek, true);
    },

    // Repair a campaign that missed one or more weekly polling calls. This is
    // intentionally idempotent: an already-generated week is never given a
    // second random batch of surveys, and closed snapshots are immutable.
    ensureWeeklyHistoryThrough: function(targetWeek, logCurrentWeek) {
        this.init(); // Also upgrades older campaign state containers.

        var throughWeek = Number(targetWeek);
        if (!isFinite(throughWeek)) throughWeek = 0;
        throughWeek = Math.floor(throughWeek);
        if (throughWeek <= 0) return;

        if (!Array.isArray(gameData.pollingGeneratedWeeks)) gameData.pollingGeneratedWeeks = [-1, 0];
        gameData.pollingGeneratedWeeks = gameData.pollingGeneratedWeeks
            .map(function(week) { return Number(week); })
            .filter(function(week) { return isFinite(week); });

        var isPrimary = typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active();
        if (isPrimary) {
            for (var week = 1; week <= throughWeek; week++) {
                var generated = gameData.pollingGeneratedWeeks.indexOf(week) !== -1;
                if (generated) continue;
                this.generatePrimaryPollsForWeek(week, !!logCurrentWeek && week === throughWeek);
                this.calculatePrimaryAveragesForWeek(week);
                gameData.pollingGeneratedWeeks.push(week);
            }
            gameData.pollingGeneratedWeeks.sort(function(a, b) { return a - b; });
            return;
        }

        var targets = Object.keys(STATES).concat(['USA']);
        for (var week = 1; week <= throughWeek; week++) {
            var generated = gameData.pollingGeneratedWeeks.indexOf(week) !== -1;
            if (generated) {
                // Historical weeks are strictly immutable: never regenerate polls or recalculate averages!
                continue;
            }

            for (var ti = 0; ti < targets.length; ti++) {
                var target = targets[ti];
                this.generatePollsForWeek(week, !!logCurrentWeek && week === throughWeek && target === 'USA', target);
            }

            this.calculateAveragesForWeek(week, false);
            gameData.pollingGeneratedWeeks.push(week);
        }

        gameData.pollingGeneratedWeeks.sort(function(a, b) { return a - b; });
    },

    // Return the weekly probability that a national "all states" pollster
    // conducts a survey in a particular state. The preset may provide an
    // explicit state probability in a future data revision; otherwise retain
    // the frequency/tier/closeness model. Explicit values may be written as
    // either 0-1 or 0-100 probabilities.
    getStatePollProbability: function(pollster, stateCode, freq) {
        var explicit = null;
        var maps = [pollster.stateProbabilities, pollster.stateProbability, pollster.stateChances, pollster.probabilities];
        for (var mi = 0; mi < maps.length && explicit === null; mi++) {
            var map = maps[mi];
            if (map && map[stateCode] !== undefined) explicit = Number(map[stateCode]);
        }
        if (explicit !== null && isFinite(explicit)) {
            if (explicit >= 0 && explicit <= 1) explicit *= 100;
            return Math.max(0, Math.min(100, explicit));
        }

        if (typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active() && typeof PrimaryCampaign !== 'undefined') {
            var pState = PrimaryCampaign.state();
            var party = (typeof PrimaryNative.getFocusedParty === 'function') ? PrimaryNative.getFocusedParty() : (pState ? pState.playerParty : 'D');
            var contests = PrimaryCampaign.getContests(party) || [];
            var c = contests.find(function(entry) { return entry.state === stateCode; });
            if (c) {
                if (c.status === 'complete') {
                    return 0; // Completed contest receives NO MORE POLLS
                }
                var curDate = (typeof gameData !== 'undefined' && gameData.currentDate) ? new Date(gameData.currentDate) : new Date();
                var cDate = new Date(c.date + 'T12:00:00');
                var daysUntil = (cDate - curDate) / (1000 * 60 * 60 * 24);
                if (daysUntil < 0) return 0;
                if (daysUntil >= 0 && daysUntil <= 14) {
                    return Math.max(0, Math.min(100, freq * 1.8));
                } else if (daysUntil > 14 && daysUntil <= 35) {
                    return Math.max(0, Math.min(100, freq * 1.1));
                } else if (daysUntil > 35 && daysUntil <= 60) {
                    return Math.max(0, Math.min(100, freq * 0.55));
                } else if (daysUntil > 60) {
                    return Math.max(0, Math.min(100, freq * 0.12));
                }
            } else {
                return 0;
            }
        }

        var tier = this.stateTiers[stateCode] || 3;
        var baseTierFactor = 0.025;
        if (tier === 1) baseTierFactor = 0.35;
        else if (tier === 2) baseTierFactor = 0.12;
        else if (tier === 4) baseTierFactor = 0.008;

        // Pollsters concentrate on close races and spend less field capacity
        // on noncompetitive states, while still allowing occasional coverage.
        var sObj = (typeof gameData !== 'undefined' && gameData.states) ? gameData.states[stateCode] : null;
        var curMargin = sObj ? Math.abs(sObj.margin || 0) : Math.abs(STATES[stateCode].lean || 15);
        var closenessMod = 1.0;
        if (curMargin <= 2.5) closenessMod = 2.2;
        else if (curMargin <= 5.0) closenessMod = 1.6;
        else if (curMargin <= 9.0) closenessMod = 1.2;
        else if (curMargin >= 20.0) closenessMod = 0.6;
        return Math.max(0, Math.min(100, freq * baseTierFactor * closenessMod));
    },

    // targetFilter is optional; the repair path uses it to fill only one
    // missing target without duplicating records for the other states.
    generatePollsForWeek: function(targetWeek, shouldLogNational, targetFilter) {
        if (typeof POLLSTERS_DATA === 'undefined' || !POLLSTERS_DATA.pollsterList) return;
        
        for (var i = 0; i < POLLSTERS_DATA.pollsterList.length; i++) {
            var pollster = POLLSTERS_DATA.pollsterList[i];
            var freq = pollster.frequency || 25;
            
            // Check for Internal Pollsters modifying frequency based on ground game
            var isDemInternal = pollster.name.indexOf('(Democratic Internal)') !== -1;
            var isRepInternal = pollster.name.indexOf('(Republican Internal)') !== -1;
            var isPlayerInternal = (isDemInternal && gameData.selectedParty === 'D') || (isRepInternal && gameData.selectedParty === 'R');
            
            if (isPlayerInternal && gameData.groundOps && gameData.groundOps.voterFiles) {
                var avgVf = 0;
                var scCount = 0;
                for (var sc in gameData.groundOps.voterFiles) {
                    avgVf += (gameData.groundOps.voterFiles[sc].quality || 0);
                    scCount++;
                }
                if (scCount > 0) avgVf /= scCount;
                freq += (avgVf * 15);
            }
            
            var pollsToGenerate = [];
            
            for (var j = 0; j < pollster.pollType.length; j++) {
                var pType = pollster.pollType[j];
                
                // National Tracking Polls
                if (pType.id === 'all' || pType.id === 'national') {
                    if ((!targetFilter || targetFilter === 'USA') && Math.random() * 100 < (freq * 0.75)) {
                        pollsToGenerate.push({ target: 'USA', isNational: true });
                    }
                }
                
                // State Polling from National Pollsters
                if (pType.id === 'all') {
                    for (var sCode in STATES) {
                        if (targetFilter && targetFilter !== sCode) continue;
                        var tier = this.stateTiers[sCode] || 3;
                        var stateChance = this.getStatePollProbability(pollster, sCode, freq);
                        if (Math.random() * 100 < stateChance) {
                            pollsToGenerate.push({ target: sCode, isNational: false, tier: tier });
                        }
                    }
                } else if (pType.id === 'specificState') {
                    // State-specific Pollster (e.g. Marquette in WI, Muhlenberg in PA, UNH in NH, etc.)
                    var sCode = pType.state;
                    if (sCode && STATES[sCode] && (!targetFilter || targetFilter === sCode)) {
                        var homeChance = freq * 0.85;
                        if (Math.random() * 100 < homeChance) {
                            var tier = this.stateTiers[sCode] || 2;
                            pollsToGenerate.push({ target: sCode, isNational: false, tier: tier });
                        }
                    }
                }
            }
            
            // Generate polls pulling directly from aggregated state/national truth
            for (var k = 0; k < pollsToGenerate.length; k++) {
                var pollItem = pollsToGenerate[k];
                var target = pollItem.target;
                var isNat = (target === 'USA' || pollItem.isNational);
                var trueData = isNat ? Utils.getTrueNationalPollingByParty() : Utils.getTrueStatePollingByParty(target);
                
                if (!trueData) continue;
                
                // Sample sizes calibrated by tier and national scope
                var sampleSize = 800;
                if (isNat) {
                    var minS = pollster.sampleMin || 1000;
                    var maxS = pollster.sampleMax || 3200;
                    sampleSize = Math.round(minS + Math.random() * (maxS - minS));
                } else {
                    var tier = pollItem.tier || this.stateTiers[target] || 3;
                    if (tier === 1) sampleSize = Math.round(600 + Math.random() * 800);      // 600 - 1400
                    else if (tier === 2) sampleSize = Math.round(500 + Math.random() * 600); // 500 - 1100
                    else sampleSize = Math.round(400 + Math.random() * 400);                 // 400 - 800
                }
                
                // Determine sample type and likely-voter model based on cycle timing and pollster
                // Early weeks (< 8): Predominantly Registered Voters (RV)
                // Late weeks (>= 8): Transition to Likely Voter (LV) screens
                var sampleType = 'LV';
                var lvModelName = 'Turnout History Model';
                var lvMethod = 'past_turnout';

                if (targetWeek < 8) {
                    if (Math.random() < 0.78) {
                        sampleType = 'RV';
                        lvModelName = 'Registered Voters';
                        lvMethod = 'registered_voters';
                    } else {
                        sampleType = 'LV';
                        lvModelName = 'Early LV Screen';
                        lvMethod = 'past_turnout';
                    }
                } else {
                    if (Math.random() < 0.12) {
                        sampleType = 'RV';
                        lvModelName = 'Registered Voters';
                        lvMethod = 'registered_voters';
                    } else {
                        sampleType = 'LV';
                        var pCodeNum = (pollster.name || '').charCodeAt(0) % 3;
                        if (pCodeNum === 0) {
                            lvModelName = 'Turnout History Model';
                            lvMethod = 'past_turnout';
                        } else if (pCodeNum === 1) {
                            lvModelName = 'Enthusiasm Screen';
                            lvMethod = 'enthusiasm';
                        } else {
                            lvModelName = 'Blended Screen';
                            lvMethod = 'hybrid';
                        }
                    }
                }

                var generatedPoll = this.simulatePoll(trueData, pollster, target, isPlayerInternal, targetWeek, sampleType, lvMethod, sampleSize);
                
                if (!gameData.pollingHistory[target]) gameData.pollingHistory[target] = [];
                gameData.pollingHistory[target].push({
                    week: targetWeek,
                    date: this._randomDateInWeek(targetWeek),
                    pollster: pollster.name,
                    sampleSize: sampleSize,
                    sampleType: sampleType,
                    lvModel: lvModelName,
                    poll: generatedPoll,
                    isNational: isNat
                });
                
                if (isNat && shouldLogNational && Math.random() < 0.25) {
                    var dem = generatedPoll.D || 0;
                    var rep = generatedPoll.R || 0;
                    var margin = dem - rep;
                    var leadStr = margin > 0 ? "D+" + margin.toFixed(1) : "R+" + Math.abs(margin).toFixed(1);
                    if (Math.abs(margin) < 0.5) leadStr = "TIE";
                    Utils.addLog("📊 National Poll: " + pollster.name + " (" + sampleType + ") shows " + leadStr);
                }
            }
        }
    },

    generatePrimaryPollsForWeek: function(targetWeek, shouldLog) {
        if (typeof POLLSTERS_DATA === 'undefined' || !POLLSTERS_DATA.pollsterList) return;
        if (typeof PrimaryCampaign === 'undefined' || !PrimaryCampaign.state) return;
        var pState = PrimaryCampaign.state();
        if (!pState || !pState.parties) return;

        var parties = Object.keys(pState.parties);
        var currentDt = (typeof gameData !== 'undefined' && gameData.currentDate) ? new Date(gameData.currentDate) : new Date('2028-01-01');

        for (var pIdx = 0; pIdx < parties.length; pIdx++) {
            var party = parties[pIdx];
            var roster = PrimaryCampaign.roster(party, true);
            if (!roster.length) continue;
            var activeCandidates = roster.filter(function(a){ return a.status !== 'suspended'; });
            if (!activeCandidates.length) continue;

            var contests = PrimaryCampaign.getContests(party) || [];

            for (var i = 0; i < POLLSTERS_DATA.pollsterList.length; i++) {
                var pollster = POLLSTERS_DATA.pollsterList[i];
                var baseFreq = (pollster.frequency || 25) * 0.38;
                var pollsToGenerate = [];

                for (var j = 0; j < (pollster.pollType || []).length; j++) {
                    var pType = pollster.pollType[j];

                    // 1. National Primary Tracking Polls
                    if (pType.id === 'all' || pType.id === 'national') {
                        if (Math.random() * 100 < (baseFreq * 0.52)) {
                            pollsToGenerate.push({ target: 'USA', isNational: true });
                        }
                    }

                    // 2. State Primary Polls
                    if (pType.id === 'all' || pType.id === 'specificState') {
                        var statesToCheck = (pType.id === 'specificState' && pType.state) ? [pType.state] : Object.keys(STATES);
                        for (var sIdx = 0; sIdx < statesToCheck.length; sIdx++) {
                            var sCode = statesToCheck[sIdx];
                            var c = contests.find(function(entry){ return entry.state === sCode && entry.delegates; });
                            // If contest not found or contest already complete: strictly NO MORE primary polls
                            if (!c || c.status === 'complete') continue;

                            var cDate = new Date(c.date + 'T12:00:00');
                            var daysUntil = (cDate - currentDt) / (1000 * 60 * 60 * 24);
                            if (daysUntil < 0) continue;

                            var weeksUntil = daysUntil / 7;
                            var isEarlyState = ['IA', 'NH', 'SC', 'NV', 'MI'].indexOf(sCode) >= 0;
                            var pollChance = 0;

                            // Calibrated primary polling frequency:
                            // Early window states (IA, NH, SC, NV, MI) receive regular statewide polls throughout
                            if (isEarlyState) {
                                if (weeksUntil <= 3.5) {
                                    pollChance = baseFreq * 2.8;
                                } else if (weeksUntil <= 7.0) {
                                    pollChance = baseFreq * 1.5;
                                } else if (weeksUntil <= 16.0) {
                                    pollChance = baseFreq * 0.75;
                                } else {
                                    pollChance = baseFreq * 0.45;
                                }
                            } else {
                                // Other states: polls ramp up as the primary contest approaches
                                if (weeksUntil <= 3.5) {
                                    pollChance = baseFreq * 1.8;
                                } else if (weeksUntil <= 7.0) {
                                    pollChance = baseFreq * 0.9;
                                } else if (weeksUntil <= 14.0) {
                                    pollChance = baseFreq * 0.35;
                                } else {
                                    pollChance = baseFreq * 0.08;
                                }
                            }

                            if (pType.id === 'specificState') {
                                pollChance = Math.max(pollChance, baseFreq * 2.2);
                            }

                            if (Math.random() * 100 < pollChance) {
                                pollsToGenerate.push({ target: sCode, isNational: false, weeksUntil: weeksUntil });
                            }
                        }
                    }
                }

                for (var k = 0; k < pollsToGenerate.length; k++) {
                    var item = pollsToGenerate[k];
                    var target = item.target;
                    var isNat = item.isNational || (target === 'USA');

                    var trueDist = (typeof PrimaryNative !== 'undefined') ? PrimaryNative.live(isNat ? null : target, party) : null;
                    if (!trueDist) continue;

                    var minS = isNat ? (pollster.sampleMin || 800) : 450;
                    var maxS = isNat ? (pollster.sampleMax || 1800) : 1000;
                    var sampleSize = Math.round(minS + Math.random() * (maxS - minS));

                    var sampleType = (item.weeksUntil !== undefined && item.weeksUntil <= 4.0) ? 'LV' : (Math.random() < 0.65 ? 'RV' : 'LV');
                    var lvModelName = sampleType === 'LV' ? 'Likely Primary Voters' : 'Registered Voters';

                    var pollShares = this.simulatePrimaryPollShares(trueDist, party, pollster, target, sampleSize, sampleType);

                    gameData.pollingHistory[target] = gameData.pollingHistory[target] || [];
                    var pDate = this._randomDateInWeek(targetWeek);
                    gameData.pollingHistory[target].push({
                        week: targetWeek,
                        date: pDate,
                        pollster: pollster.name,
                        pollsterRating: pollster.rating || 3.0,
                        sampleSize: sampleSize,
                        sampleType: sampleType,
                        lvModel: lvModelName,
                        party: party,
                        poll: pollShares,
                        isNational: isNat
                    });

                    if (shouldLog && isNat && party === pState.playerParty && Math.random() < 0.3) {
                        var candKeys = Object.keys(pollShares).filter(function(id){ return id !== 'Undecided' && PrimaryCampaign.actor(id); }).sort(function(a,b){ return (pollShares[b]||0) - (pollShares[a]||0); });
                        var leaderAct = candKeys[0] ? PrimaryCampaign.actor(candKeys[0]) : null;
                        var leadName = leaderAct ? leaderAct.candidate.name : 'Leader';
                        var marginVal = candKeys.length > 1 ? ((pollShares[candKeys[0]]||0) - (pollShares[candKeys[1]]||0)).toFixed(1) : ((pollShares[candKeys[0]]||0)).toFixed(1);
                        Utils.addLog("📊 " + pollster.name + " (" + sampleType + ") National " + (PARTIES[party] ? PARTIES[party].name : party) + " Primary: " + leadName + " +" + marginVal + "%");
                    }
                }
            }
        }
    },

    simulatePrimaryPollShares: function(trueDist, party, pollster, target, sampleSize, sampleType) {
        var roster = PrimaryCampaign.roster(party, true);
        var activeIds = roster.filter(function(a){ return a.status !== 'suspended'; }).map(function(a){ return a.id; });
        var suspendedIds = roster.filter(function(a){ return a.status === 'suspended'; }).map(function(a){ return a.id; });

        // 1. Undecided share modeling (matching general election LV vs RV screen methodology)
        var trueUndecided = 12.0;
        if (trueDist && trueDist.undecided !== undefined) {
            trueUndecided = trueDist.undecided <= 1.0 ? (trueDist.undecided * 100) : trueDist.undecided;
        }
        var sType = sampleType || (Math.random() < 0.65 ? 'RV' : 'LV');
        var uScreenShift = (sType === 'RV') ? (1.5 + Math.random() * 2.5) : (-1.5 - Math.random() * 2.0);
        var uNoise = (typeof Utils !== 'undefined' && Utils.gaussianNoise) ? Utils.gaussianNoise(0, 1.2) : (Math.random() - 0.5) * 2.4;
        var simUndecided = Math.max(3.0, Math.min(65.0, trueUndecided + uScreenShift + uNoise));
        var decidedBudget = Math.max(0, 100.0 - simUndecided);

        // 2. Base candidate shares extraction
        var baseShares = {};
        var totalBase = 0;
        for (var i = 0; i < activeIds.length; i++) {
            var id = activeIds[i];
            var val = 0;
            if (trueDist && trueDist.shares && trueDist.shares[id] !== undefined) {
                val = trueDist.shares[id] <= 1.0 ? trueDist.shares[id] * 100 : trueDist.shares[id];
            } else if (trueDist && trueDist[id] !== undefined) {
                val = trueDist[id] <= 1.0 ? trueDist[id] * 100 : trueDist[id];
            } else if (trueDist && trueDist.votes && trueDist.votes[id] !== undefined) {
                var totalVotes = Object.values(trueDist.votes).reduce(function(s, v){ return s + v; }, 0);
                val = totalVotes ? (trueDist.votes[id] / totalVotes) * 100 : 0;
            }
            baseShares[id] = Math.max(0.001, val);
            totalBase += baseShares[id];
        }

        // Normalize base shares so fractions sum to 1.0
        var baseFractions = {};
        for (var i = 0; i < activeIds.length; i++) {
            var id = activeIds[i];
            baseFractions[id] = totalBase > 0 ? (baseShares[id] / totalBase) : (1.0 / activeIds.length);
        }

        // 3. Multinomial standard error & fieldwork error (identical to statewide polls in general election)
        var n = Math.max(200, Number(sampleSize) || 700);
        var designEffect = 1.15 + Math.random() * 0.25;
        var pRating = (pollster && pollster.rating) ? pollster.rating : 3.0;
        var fieldworkSd = Math.max(0.18, (5.0 - pRating) * 0.22);

        var rawScores = {};
        var totalRaw = 0;
        for (var i = 0; i < activeIds.length; i++) {
            var id = activeIds[i];
            var p_i = baseFractions[id];
            // Gaussian sampling standard error for candidate with proportion p_i
            var sigma_i = Math.sqrt((p_i * (1.0 - p_i) * designEffect) / n) * 100.0;
            var samplingError = (typeof Utils !== 'undefined' && Utils.gaussianNoise)
                ? Utils.gaussianNoise(0, Math.max(0.25, sigma_i))
                : ((Math.random() - 0.5) * 2 * sigma_i);
            var fieldworkError = (typeof Utils !== 'undefined' && Utils.gaussianNoise)
                ? Utils.gaussianNoise(0, fieldworkSd)
                : ((Math.random() - 0.5) * 2 * fieldworkSd);

            // Raw candidate score with Gaussian error
            var score = Math.max(0.1, p_i * 100.0 + samplingError + fieldworkError);
            rawScores[id] = score;
            totalRaw += score;
        }

        // 4. Exact budget normalization (active candidates + Undecided sum exactly to 100.0%)
        var result = { Undecided: simUndecided };
        for (var i = 0; i < activeIds.length; i++) {
            var id = activeIds[i];
            result[id] = totalRaw > 0 ? (rawScores[id] / totalRaw) * decidedBudget : 0;
        }
        for (var i = 0; i < suspendedIds.length; i++) {
            result[suspendedIds[i]] = 0;
        }
        return result;
    },

    calculatePrimaryAveragesForWeek: function(calcWeek) {
        if (typeof PrimaryCampaign === 'undefined' || !PrimaryCampaign.state) return;
        var pState = PrimaryCampaign.state();
        if (!pState || !pState.parties) return;

        var parties = Object.keys(pState.parties);
        var targets = ['USA'].concat(Object.keys(STATES));

        for (var pIdx = 0; pIdx < parties.length; pIdx++) {
            var party = parties[pIdx];
            var roster = PrimaryCampaign.roster(party, true);
            var candIds = roster.map(function(a){ return a.id; });
            var contests = PrimaryCampaign.getContests(party) || [];

            for (var tIdx = 0; tIdx < targets.length; tIdx++) {
                var target = targets[tIdx];
                var isNat = (target === 'USA');
                var c = !isNat ? contests.find(function(entry){ return entry.state === target && entry.delegates; }) : null;

                var polls = (gameData.pollingHistory && gameData.pollingHistory[target]) || [];
                var eligiblePolls = polls.filter(function(p){
                    return p.party === party && p.week <= calcWeek && (calcWeek - p.week) <= 6;
                });

                var normalizedAvg = null;
                var currentWeekPollCount = eligiblePolls.filter(function(p){ return p.week === calcWeek; }).length;

                if (c && c.status === 'complete' && c.result && c.result.shares) {
                    normalizedAvg = { Undecided: 0 };
                    candIds.forEach(function(id){
                        normalizedAvg[id] = c.result.shares[id] || 0;
                    });
                } else if (eligiblePolls.length > 0) {
                    var weightedSums = { Undecided: 0 };
                    candIds.forEach(function(id){ weightedSums[id] = 0; });
                    var totalWeight = 0;

                    for (var i = 0; i < eligiblePolls.length; i++) {
                        var pObj = eligiblePolls[i];
                        var age = calcWeek - pObj.week;
                        var wRecency = Math.exp(-Math.LN2 * (age / 2.0));
                        var wSample = Math.sqrt((pObj.sampleSize || 800) / 800);
                        var wRating = ((pObj.pollsterRating || 3.0) / 3.0);
                        var weight = wRecency * wSample * wRating;
                        totalWeight += weight;

                        candIds.forEach(function(id){
                            weightedSums[id] += (pObj.poll[id] || 0) * weight;
                        });
                        weightedSums.Undecided += (pObj.poll.Undecided || 0) * weight;
                    }

                    var blendAvg = { Undecided: totalWeight > 0 ? (weightedSums.Undecided / totalWeight) : 10 };
                    var decSum = 0;
                    candIds.forEach(function(id){
                        blendAvg[id] = totalWeight > 0 ? (weightedSums[id] / totalWeight) : 0;
                        decSum += blendAvg[id];
                    });

                    var targetDec = Math.max(0, 100 - blendAvg.Undecided);
                    normalizedAvg = { Undecided: blendAvg.Undecided };
                    candIds.forEach(function(id){
                        normalizedAvg[id] = decSum > 0 ? (blendAvg[id] / decSum) * targetDec : 0;
                    });
                } else {
                    // Carry forward previous week's average if available
                    var prevHist = gameData.weeklyAverageHistory && gameData.weeklyAverageHistory[target + '|' + party];
                    var prevEntry = prevHist && prevHist.length > 0 ? prevHist[prevHist.length - 1] : null;
                    if (prevEntry && prevEntry.avg && calcWeek > 0) {
                        normalizedAvg = Object.assign({}, prevEntry.avg);
                    } else {
                        var tr = (typeof PrimaryNative !== 'undefined') ? PrimaryNative.live(isNat ? null : target, party) : null;
                        var uRate = (tr && tr.undecided !== undefined) ? (tr.undecided <= 1.0 ? tr.undecided * 100 : tr.undecided) : 12;
                        var decTarget = Math.max(0, 100 - uRate);
                        var sumB = 0;
                        var baseScores = {};
                        candIds.forEach(function(id){
                            var s = 0;
                            if (tr && tr.shares && tr.shares[id] !== undefined) {
                                s = tr.shares[id] <= 1.0 ? tr.shares[id] * 100 : tr.shares[id];
                            } else if (tr && tr[id] !== undefined) {
                                s = tr[id] <= 1.0 ? tr[id] * 100 : tr[id];
                            }
                            baseScores[id] = s;
                            sumB += s;
                        });
                        normalizedAvg = { Undecided: uRate };
                        candIds.forEach(function(id){
                            normalizedAvg[id] = sumB > 0 ? (baseScores[id] / sumB) * decTarget : 0;
                        });
                    }
                }

                var histKey = target + '|' + party;
                gameData.weeklyAverageHistory[histKey] = gameData.weeklyAverageHistory[histKey] || [];
                gameData.weeklyAverageHistory[histKey] = gameData.weeklyAverageHistory[histKey].filter(function(e){ return e.week !== calcWeek; });
                gameData.weeklyAverageHistory[histKey].push({
                    week: calcWeek,
                    date: Polling._weekStartDate(calcWeek),
                    avg: Object.assign({}, normalizedAvg),
                    party: party,
                    pollCount: currentWeekPollCount
                });
                gameData.weeklyAverageHistory[histKey].sort(function(a, b){ return a.week - b.week; });

                if (pState.nativePolls) {
                    pState.nativePolls[histKey] = Object.assign({}, normalizedAvg);
                }

                if (party === pState.playerParty) {
                    gameData.weeklyAverageHistory[target] = gameData.weeklyAverageHistory[target] || [];
                    gameData.weeklyAverageHistory[target] = gameData.weeklyAverageHistory[target].filter(function(e){ return e.week !== calcWeek; });
                    gameData.weeklyAverageHistory[target].push({
                        week: calcWeek,
                        date: Polling._weekStartDate(calcWeek),
                        avg: Object.assign({}, normalizedAvg),
                        source: currentWeekPollCount ? 'poll-average' : 'carry-forward',
                        pollCount: currentWeekPollCount
                    });
                    gameData.weeklyAverageHistory[target].sort(function(a, b){ return a.week - b.week; });

                    gameData.pollingAverages[target] = Object.assign({}, normalizedAvg);
                    if (pState.nativePolls) {
                        pState.nativePolls[target] = Object.assign({}, normalizedAvg);
                    }
                }
            }
        }

        if (typeof PrimaryNative !== 'undefined' && PrimaryNative.updatePartyPollSnapshot) {
            PrimaryNative.updatePartyPollSnapshot();
        }
    },
    
    getPollGroupMargin: function(groupId) {
        var support = gameData.interestGroupSupport && gameData.interestGroupSupport[groupId];
        var dem = gameData.demTicket && gameData.demTicket.pres;
        var rep = gameData.repTicket && gameData.repTicket.pres;
        var demSupport = support && dem && Number(support[dem.id]);
        var repSupport = support && rep && Number(support[rep.id]);
        if (isFinite(demSupport) && isFinite(repSupport) && demSupport + repSupport > 0) {
            return 100 * (demSupport - repSupport) / (demSupport + repSupport);
        }

        var group = typeof INTEREST_GROUPS !== 'undefined' ? INTEREST_GROUPS[groupId] : null;
        var base = group && group.support ? group.support : null;
        var d = base && Number(base.D);
        var r = base && Number(base.R);
        return isFinite(d) && isFinite(r) && d + r > 0 ? 100 * (d - r) / (d + r) : null;
    },

    getPollGroupShares: function(stateCode, groupIds) {
        var totals = {};
        var denominator = 0;
        var counties = (typeof Counties !== 'undefined' && Counties.countyData) ? Counties.countyData : {};
        Object.keys(counties).forEach(function(fips) {
            var county = counties[fips];
            var countyState = county.s || (typeof Counties.getStateCodeFromFips === 'function'
                ? Counties.getStateCodeFromFips(String(fips).padStart(5, '0').substring(0, 2))
                : null);
            if (stateCode !== 'USA' && countyState !== stateCode) return;
            var population = Number(county.regVoters || county.p || 0);
            if (!(population > 0)) return;
            denominator += population;
            groupIds.forEach(function(groupId) {
                var share = 0;
                if (typeof Electorate !== 'undefined' && Electorate.share) {
                    share = Electorate.share(county, groupId);
                } else if (county.ig) {
                    share = (Number(county.ig[groupId]) || 0) / 100;
                }
                if (groupId === 'white' || groupId === 'black' || groupId === 'hispanic' || groupId === 'asian' || groupId === 'native' || groupId === 'pacific' || groupId === 'multiracial' || groupId === 'other_race') {
                    if (typeof Electorate !== 'undefined' && Electorate.rootGroup && county.electorateCells) {
                        share = county.electorateCells.reduce(function(total, cell) {
                            return total + (Electorate.rootGroup(cell.group) === groupId ? Number(cell.weight || 0) : 0);
                        }, 0);
                    }
                }
                totals[groupId] = (totals[groupId] || 0) + population * Math.max(0, Math.min(1, share));
            });
        });
        var shares = {};
        groupIds.forEach(function(groupId) {
            shares[groupId] = denominator > 0 ? (totals[groupId] || 0) / denominator : 0;
        });
        return shares;
    },

    getPollCompositionTilt: function(stateCode, sampleType, method) {
        var self = this;
        var effect = 0;
        function dimensionTilt(groups, factors, residualWeight) {
            var shares = self.getPollGroupShares(stateCode, groups);
            var rows = [];
            var populationTotal = 0;
            var respondentTotal = 0;
            var populationMargin = 0;
            var respondentMargin = 0;
            groups.forEach(function(groupId) {
                var share = shares[groupId] || 0;
                var groupMargin = self.getPollGroupMargin(groupId);
                if (!(share > 0) || groupMargin === null) return;
                var factor = factors[groupId] === undefined ? 1 : factors[groupId];
                if (method === 'enthusiasm' && typeof gameData.interestGroupTurnout === 'object') {
                    var baseline = Number(typeof BASE_TURNOUT_RATES !== 'undefined' && BASE_TURNOUT_RATES[groupId]);
                    var current = Number(gameData.interestGroupTurnout[groupId]);
                    if (baseline > 0 && isFinite(current)) factor *= Math.max(0.82, Math.min(1.18, 1 + ((current / baseline) - 1) * 0.18));
                }
                rows.push({ share: share, factor: factor, margin: groupMargin });
                populationTotal += share;
                respondentTotal += share * factor;
            });
            if (!populationTotal || !respondentTotal) return 0;
            rows.forEach(function(row) {
                populationMargin += (row.share / populationTotal) * row.margin;
                respondentMargin += (row.share * row.factor / respondentTotal) * row.margin;
            });
            return (respondentMargin - populationMargin) * residualWeight;
        }

        // Residual representation errors remain after normal demographic weighting.
        // Propensity differences are deliberately modest and vary slightly by poll.
        var variation = 0.85 + Math.random() * 0.3;
        effect += dimensionTilt(
            ['white', 'black', 'hispanic', 'asian', 'native', 'pacific', 'multiracial', 'other_race'],
            { white: 1.12, black: 0.94, hispanic: 0.94, asian: 0.97, native: 0.92, pacific: 0.94, multiracial: 0.95, other_race: 0.95 },
            0.22 * variation
        );
        effect += dimensionTilt(
            ['college', 'noncollege'],
            { college: 1.12, noncollege: 0.91 },
            0.26 * variation
        );

        var ageFactors;
        if (sampleType === 'RV' || method === 'registered_voters') {
            ageFactors = { youth: 0.94, age25_44: 0.98, age45_64: 1.02, seniors: 1.06 };
        } else if (method === 'past_turnout') {
            ageFactors = { youth: 0.78, age25_44: 0.91, age45_64: 1.06, seniors: 1.15 };
        } else {
            ageFactors = { youth: 0.87, age25_44: 0.96, age45_64: 1.04, seniors: 1.1 };
        }
        effect += dimensionTilt(['youth', 'age25_44', 'age45_64', 'seniors'], ageFactors, 0.2 * variation);
        effect += dimensionTilt(
            ['urban', 'suburban', 'rural'],
            { urban: 1.03, suburban: 1.02, rural: 0.96 },
            0.1 * variation
        );
        return Math.max(-2.5, Math.min(2.5, effect));
    },

    simulatePoll: function(trueData, pollster, stateCode, isPlayerInternal, week, sampleType, lvMethod, sampleSize) {
        var accuracyMod = 1.0;
        if (isPlayerInternal && stateCode !== 'USA' && gameData.groundOps && gameData.groundOps.voterFiles && gameData.groundOps.voterFiles[stateCode]) {
            var vfQuality = gameData.groundOps.voterFiles[stateCode].quality || 0;
            accuracyMod = 1.0 - (vfQuality * 0.4);
        }
        
        var currentWeek = (week !== undefined) ? Number(week) : ((typeof gameData !== 'undefined' && gameData.currentWeek !== undefined) ? Number(gameData.currentWeek) : 0);
        var sType = sampleType || (currentWeek < 8 ? (Math.random() < 0.78 ? 'RV' : 'LV') : (Math.random() < 0.12 ? 'RV' : 'LV'));
        var method = lvMethod || (sType === 'RV' ? 'registered_voters' : 'past_turnout');

        // Pollster house effects are expressed as a signed D-R margin adjustment.
        var biasVal = 0;
        if (pollster.biasMin !== undefined && pollster.biasMax !== undefined) {
            biasVal = (pollster.biasMin + Math.random() * (pollster.biasMax - pollster.biasMin));
        }

        // Sampling error scales with poll size and a modest design effect for online
        // panels, weighting, and clustered phone samples. Larger samples are steadier.
        var n = Math.max(100, Number(sampleSize) || 800);
        var dShare = (Number(trueData && trueData.D) || 0) / 100;
        var rShare = (Number(trueData && trueData.R) || 0) / 100;
        var netShare = dShare - rShare;
        var samplingVariance = Math.max(0.01, dShare + rShare - (netShare * netShare));
        var designEffect = 1.15 + Math.random() * 0.3;
        var samplingSd = 100 * Math.sqrt(samplingVariance * designEffect / n) * accuracyMod;
        var normalDraw = Math.sqrt(-2 * Math.log(Math.max(0.000001, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
        var samplingError = Math.max(-2.5 * samplingSd, Math.min(2.5 * samplingSd, normalDraw * samplingSd));
        var fieldworkSd = Math.min(0.8, Math.max(0.25, Math.abs(Number(pollster.marginMax) || 3) * 0.14));
        var fieldworkError = (Math.random() - 0.5) * 2 * fieldworkSd;
        var marginErrorVal = samplingError + fieldworkError;

        // ─────────────────────────────────────────────────────────────
        // 3. ADDITIONAL SYSTEMIC BIASES (Demographic Nonresponse & LV Modeling)
        // ─────────────────────────────────────────────────────────────
        var houseMarginShift = pollster.biasParty === 'R' ? -biasVal : (pollster.biasParty === 'D' ? biasVal : 0);

        // Response skews are residuals after routine weighting. The composition
        // effect follows local group shares and current group support rather than
        // imposing the same partisan swing on every poll.
        var demographicTilt = !isPlayerInternal ? this.getPollCompositionTilt(stateCode, sType, method) : 0;
        var nonresponseTilt = !isPlayerInternal ? -(0.1 + Math.random() * 0.55) : 0; // small residual R underresponse, not a fixed multi-point shift
        var turnoutScreenTilt = 0;
        if (sType === 'RV') {
            // RV screens include more low-propensity and newly mobilized voters.
            turnoutScreenTilt = 0.15 + Math.random() * 0.35;
        }

        // Historical turnout assumptions can lag campaign movement. Pull a small
        // part of the survey back toward the state's fundamentals, not its last winner.
        var historicalAnchorDamping = 0;
        var stateObj = stateCode !== 'USA' && gameData.states ? gameData.states[stateCode] : null;
        if (stateObj && stateObj.fundamentals && isFinite(Number(stateObj.fundamentals.thetaFundamentals)) && !isPlayerInternal) {
            var benchmarkMargin = (Number(stateObj.fundamentals.thetaFundamentals) - 0.5) * 200;
            var observedMargin = dShare * 100 - rShare * 100;
            historicalAnchorDamping = Math.max(-0.65, Math.min(0.65, (benchmarkMargin - observedMargin) * 0.08));
        }
        var humanModelVariance = (Math.random() - 0.5) * 0.9 * accuracyMod;
        var netMarginShift = houseMarginShift + marginErrorVal + demographicTilt + nonresponseTilt + turnoutScreenTilt + historicalAnchorDamping + humanModelVariance;

        var undecidedTrue = (trueData && trueData.Undecided !== undefined) ? trueData.Undecided : 6.0;
        var isPrimary = typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active();

        if (isPrimary) {
            var candKeys = Object.keys(trueData || {}).filter(function(k) { return k !== 'Undecided'; });
            if (candKeys.length === 0 && typeof PrimaryCampaign !== 'undefined') {
                var pState = PrimaryCampaign.state();
                var pParty = (typeof PrimaryNative.getFocusedParty === 'function') ? PrimaryNative.getFocusedParty() : (pState ? pState.playerParty : 'D');
                candKeys = (pState && pState.parties && pState.parties[pParty] && pState.parties[pParty].roster) || [];
            }
            var pUndecidedBase = undecidedTrue + (sType === 'RV' ? (2.0 + Math.random() * 2.5) : (-1.5 + Math.random() * 1.5));
            var pUndecidedSim = Math.max(2.0, Math.min(25.0, pUndecidedBase + (Math.random() - 0.5) * 2.0));
            var pDecidedTarget = Math.max(0, 100 - pUndecidedSim);
            var pPoll = {}, pTotal = 0;
            for (var cki = 0; cki < candKeys.length; cki++) {
                var cId = candKeys[cki];
                var cBase = (trueData && trueData[cId] !== undefined) ? Number(trueData[cId]) : 0;
                var noise = Utils.gaussianNoise(0, Math.max(0.4, samplingSd / Math.sqrt(candKeys.length)));
                pPoll[cId] = Math.max(0.1, cBase + noise);
                pTotal += pPoll[cId];
            }
            var pNormalized = { Undecided: pUndecidedSim };
            for (var cki = 0; cki < candKeys.length; cki++) {
                var cId = candKeys[cki];
                pNormalized[cId] = pTotal > 0 ? (pPoll[cId] / pTotal) * pDecidedTarget : 0;
            }
            return pNormalized;
        }

        var poll = {};
        var totalDecided = 0;
        
        var keys = Object.keys(trueData || {}).filter(function(k) { 
            return k !== 'Undecided' && Utils.isPartyOnBallot(k, stateCode); 
        });
        if (keys.length === 0) keys = ['D', 'R'];

        for (var pi = 0; pi < keys.length; pi++) {
            var party = keys[pi];
            var baseShare = (trueData && trueData[party] !== undefined) ? trueData[party] : (party === 'D' ? 48 : (party === 'R' ? 48 : 2));
            var partyShift = 0;

            if (party === 'D') {
                partyShift = netMarginShift / 2.0;
            } else if (party === 'R') {
                partyShift = -netMarginShift / 2.0;
            } else {
                // Third parties: RV polls capture more third-party curiosity; LV models squeeze them
                var tpMod = (sType === 'RV' ? 0.35 : -0.25);
                partyShift = (Math.random() - 0.5) * 0.8 + tpMod;
            }

            poll[party] = Math.max(0.1, baseShare + partyShift);
            totalDecided += poll[party];
        }
        
        // Undecided: RV polls have higher undecided (+2% to +4%); LV screens force decided choices
        var undecidedBase = undecidedTrue + (sType === 'RV' ? (2.0 + Math.random() * 2.5) : (-1.5 + Math.random() * 1.5));
        var undecidedSimulated = Math.max(2.0, Math.min(25.0, undecidedBase + (Math.random() - 0.5) * 2.0));
        var decidedTarget = Math.max(0, 100 - undecidedSimulated);
        var normalized = { Undecided: undecidedSimulated };
        
        var allParties = ['D', 'R', 'G', 'L', 'I', 'PSL'];
        for (var ap = 0; ap < allParties.length; ap++) {
            var pCode = allParties[ap];
            if (keys.indexOf(pCode) !== -1) {
                normalized[pCode] = totalDecided > 0 ? (poll[pCode] / totalDecided) * decidedTarget : 0;
            } else {
                normalized[pCode] = 0.0;
            }
        }
        return normalized;
    },
    
    // Calculates time-decay weighted polling averages across all historical polls up to current week
    calculateAverages: function() {
        var currentWeek = (typeof gameData !== 'undefined' && gameData.currentWeek !== undefined) ? gameData.currentWeek : 0;
        this.calculateAveragesForWeek(currentWeek);
    },

    calculateAveragesForWeek: function(calcWeek, forceCurrentWeekRefresh) {
        if (!gameData.weeklyAverageHistory) {
            gameData.weeklyAverageHistory = {};
        }
        if (!gameData.pollingAverages) {
            gameData.pollingAverages = {};
        }

        var targets = Object.keys(STATES).concat(['USA']);
        var activeWeek = (typeof gameData !== 'undefined' && gameData.currentWeek !== undefined) ? Number(gameData.currentWeek) : 0;
        if (!isFinite(activeWeek)) activeWeek = 0;
        
        for (var ti = 0; ti < targets.length; ti++) {
            var target = targets[ti];
            var polls = (gameData.pollingHistory && gameData.pollingHistory[target]) ? gameData.pollingHistory[target] : [];
            var targetHistory = gameData.weeklyAverageHistory[target] || [];
            var existingSnapshot = null;
            for (var snapshotIndex = 0; snapshotIndex < targetHistory.length; snapshotIndex++) {
                if (Number(targetHistory[snapshotIndex].week) === Number(calcWeek)) {
                    existingSnapshot = targetHistory[snapshotIndex];
                    break;
                }
            }
            // Once a week has closed, its published average is immutable.
            // Opening the modal or checking history must never rewrite prior dots.
            if (existingSnapshot && existingSnapshot.avg) {
                if (Number(calcWeek) === activeWeek) {
                    gameData.pollingAverages[target] = Object.assign({}, existingSnapshot.avg);
                }
                continue;
            }
            
            // Filter polls conducted on or before calcWeek
            var eligiblePolls = [];
            for (var pi = 0; pi < polls.length; pi++) {
                if (polls[pi].week <= calcWeek) {
                    eligiblePolls.push(polls[pi]);
                }
            }
            
            var trueData = (target === 'USA') ? Utils.getTrueNationalPollingByParty() : Utils.getTrueStatePollingByParty(target);
            if (!trueData) {
                var carried = gameData.pollingAverages[target];
                if (carried) {
                    gameData.weeklyAverageHistory[target] = gameData.weeklyAverageHistory[target] || [];
                    gameData.weeklyAverageHistory[target] = gameData.weeklyAverageHistory[target].filter(function(entry) { return entry.week !== calcWeek; });
                    gameData.weeklyAverageHistory[target].push({ week: calcWeek, date: this._weekStartDate(calcWeek), avg: Object.assign({}, carried), source: 'carry-forward', pollCount: 0 });
                }
                continue;
            }
            
            var isPrimaryMode = typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active();
            var activeParties = [];
            var allKeys = [];
            if (isPrimaryMode && typeof PrimaryCampaign !== 'undefined') {
                var pState = PrimaryCampaign.state();
                var pParty = (typeof PrimaryNative.getFocusedParty === 'function') ? PrimaryNative.getFocusedParty() : (pState ? pState.playerParty : 'D');
                var pRoster = (pState && pState.parties && pState.parties[pParty] && pState.parties[pParty].roster) || [];
                activeParties = pRoster.slice();
                allKeys = pRoster.concat(['Undecided']);
            } else {
                activeParties = ['D', 'R'];
                var tpList = ['G', 'L', 'I', 'PSL'];
                for (var tp = 0; tp < tpList.length; tp++) {
                    if (Utils.isPartyOnBallot(tpList[tp], target)) activeParties.push(tpList[tp]);
                }
                allKeys = activeParties.concat(['Undecided']);
            }
            
            var weightedSums = {};
            for (var k = 0; k < allKeys.length; k++) weightedSums[allKeys[k]] = 0;
            var totalWeight = 0;
            
            for (var i = 0; i < eligiblePolls.length; i++) {
                var pObj = eligiblePolls[i];
                var ageWeeks = calcWeek - pObj.week;
                if (ageWeeks > 8) continue; // Discard polls older than 8 weeks from active rolling average
                
                // Exponential time decay: half-life = 2.2 weeks
                var wRecency = Math.exp(-Math.LN2 * (ageWeeks / 2.2));
                // Sample size weight: sqrt(N / 1000)
                var n = pObj.sampleSize || 800;
                var wSample = Math.sqrt(n / 1000);
                
                var weight = wRecency * wSample;
                totalWeight += weight;
                
                for (var k = 0; k < allKeys.length; k++) {
                    var partyKey = allKeys[k];
                    var val = pObj.poll[partyKey] || 0;
                    weightedSums[partyKey] += val * weight;
                }
            }
            
            var weeklyAvg = {};
            var stateObj = (gameData && gameData.states) ? gameData.states[target] : null;
            var maxCampaignWeeks = (typeof FUNDAMENTALS_CONFIG !== 'undefined' && FUNDAMENTALS_CONFIG.CAMPAIGN_LENGTH_WEEKS)
                ? FUNDAMENTALS_CONFIG.CAMPAIGN_LENGTH_WEEKS : 18;
            var fraction = Math.min(1, Math.max(0, calcWeek / maxCampaignWeeks));
            var tauPriorInitial = (stateObj && stateObj.fundamentals && stateObj.fundamentals.tauPrior !== undefined)
                ? stateObj.fundamentals.tauPrior
                : ((typeof FUNDAMENTALS_CONFIG !== 'undefined') ? FUNDAMENTALS_CONFIG.TAU_PRIOR_INITIAL : 8.0);
            var tauPrior = tauPriorInitial * (1 - fraction);
            
            if (stateObj) {
                stateObj.pollWeightTotal = totalWeight;
            }
            
            // Bayesian precision-weighted blend between decaying fundamentals prior and empirical polls
            for (var k = 0; k < allKeys.length; k++) {
                var partyKey = allKeys[k];
                var baseVal = trueData[partyKey] || 0;
                
                // If state fundamentals theta is tracked, use it for major party prior baseline
                if (stateObj && stateObj.fundamentals && stateObj.fundamentals.thetaFundamentals !== undefined) {
                    if (partyKey === 'D') {
                        baseVal = stateObj.fundamentals.thetaFundamentals * 100;
                    } else if (partyKey === 'R') {
                        baseVal = (1 - stateObj.fundamentals.thetaFundamentals) * 100;
                    }
                }
                
                if (tauPrior + totalWeight > 0) {
                    weeklyAvg[partyKey] = (tauPrior * baseVal + weightedSums[partyKey]) / (tauPrior + totalWeight);
                } else {
                    weeklyAvg[partyKey] = baseVal;
                }
            }
            
            // Normalize decided candidates and undecided so total sum is 100%
            var decidedSum = 0;
            for (var p = 0; p < activeParties.length; p++) {
                decidedSum += (weeklyAvg[activeParties[p]] || 0);
            }
            var uPct = Math.max(1.5, Math.min(25, weeklyAvg['Undecided'] || 5.0));
            var targetDecided = Math.max(0, 100 - uPct);
            
            var normalizedAvg = { Undecided: uPct };
            for (var p = 0; p < activeParties.length; p++) {
                var pk = activeParties[p];
                normalizedAvg[pk] = decidedSum > 0 ? (weeklyAvg[pk] / decidedSum) * targetDecided : 0;
            }
            
            // Store current average
            gameData.pollingAverages[target] = normalizedAvg;
            
            // Record in weeklyAverageHistory for timeline rendering
            if (!gameData.weeklyAverageHistory[target]) {
                gameData.weeklyAverageHistory[target] = [];
            }
            
            var existingIdx = -1;
            for (var h = 0; h < gameData.weeklyAverageHistory[target].length; h++) {
                if (gameData.weeklyAverageHistory[target][h].week === calcWeek) {
                    existingIdx = h;
                    break;
                }
            }
            
            // Record every week. If no new poll was conducted, the average is
            // still a valid carried-forward estimate and must remain visible.
            var currentWeekPollCount = eligiblePolls.filter(function(poll) { return poll.week === calcWeek; }).length;
            var priorEntry = existingIdx >= 0 ? gameData.weeklyAverageHistory[target][existingIdx] : null;
            var histEntry = { week: calcWeek, date: this._weekStartDate(calcWeek), avg: Object.assign({}, normalizedAvg), source: currentWeekPollCount ? 'poll-average' : 'carry-forward', pollCount: currentWeekPollCount };
                if (existingIdx >= 0) {
                    gameData.weeklyAverageHistory[target][existingIdx] = histEntry;
                } else {
                    gameData.weeklyAverageHistory[target].push(histEntry);
                }
            gameData.weeklyAverageHistory[target].sort(function(a, b) { return a.week - b.week; });
        }
    },

    // All current-week views use the same published snapshot as the sidebar.
    getPublishedAverage: function(target) {
        var isPrimaryMode = typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active();
        if (isPrimaryMode) {
            var focusedP = (typeof PrimaryNative.getFocusedParty === 'function') ? PrimaryNative.getFocusedParty() : 'D';
            var histKey = target + '|' + focusedP;
            if (gameData.weeklyAverageHistory && gameData.weeklyAverageHistory[histKey] && gameData.weeklyAverageHistory[histKey].length > 0) {
                var lastEntry = gameData.weeklyAverageHistory[histKey][gameData.weeklyAverageHistory[histKey].length - 1];
                if (lastEntry && lastEntry.avg) return lastEntry.avg;
            }
            if (typeof PrimaryNative.pollMap === 'function') {
                return PrimaryNative.pollMap(target === 'USA' ? null : target, focusedP);
            }
        }
        if (gameData.frozenPollSnapshot && gameData.frozenPollSnapshot[target]) {
            return gameData.frozenPollSnapshot[target];
        }
        return gameData.pollingAverages && gameData.pollingAverages[target] || null;
    },

    // Draw the weekly candidate averages with one scale across the polling history.
    renderPollingChartSVG: function(target) {
        var isPrimaryMode = typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active();
        var focusedP = isPrimaryMode ? ((typeof PrimaryNative.getFocusedParty === 'function') ? PrimaryNative.getFocusedParty() : 'D') : null;
        var histKey = isPrimaryMode ? (target + '|' + focusedP) : target;
        var history = (gameData.weeklyAverageHistory && (gameData.weeklyAverageHistory[histKey] || (!isPrimaryMode ? gameData.weeklyAverageHistory[target] : null)))
            ? (gameData.weeklyAverageHistory[histKey] || (!isPrimaryMode ? gameData.weeklyAverageHistory[target] : [])).slice()
            : [];

        if (!history || history.length === 0) {
            var allPolls = (gameData.pollingHistory && gameData.pollingHistory[target]) ? gameData.pollingHistory[target] : [];
            var polls = isPrimaryMode ? allPolls.filter(function(p){ return !p.party || p.party === focusedP; }) : allPolls;
            if (!polls || polls.length === 0) {
                var publishedOnly = this.getPublishedAverage(target);
                if (!publishedOnly) return '';
                var publishedWeek = Number(gameData.currentWeek) || 0;
                history = [{ week: publishedWeek, date: this._weekStartDate(publishedWeek), avg: Object.assign({}, publishedOnly) }];
            } else {
                var weekMap = {};
                for (var i = 0; i < polls.length; i++) {
                    var w = polls[i].week;
                    if (!weekMap[w]) weekMap[w] = [];
                    weekMap[w].push(polls[i].poll);
                }
                var weeks = Object.keys(weekMap).map(Number).sort(function(a,b){return a-b;});
                history = [];
                for (var wi = 0; wi < weeks.length; wi++) {
                    var wk = weeks[wi];
                    var plist = weekMap[wk];
                    var avg = {};
                    var keys = Object.keys(plist[0]);
                    for (var k = 0; k < keys.length; k++) {
                        var party = keys[k];
                        var sum = 0;
                        for (var pl = 0; pl < plist.length; pl++) sum += (plist[pl][party] || 0);
                        avg[party] = sum / plist.length;
                    }
                    history.push({ week: wk, date: this._weekStartDate(wk), avg: avg });
                }
            }
        }

        if (!history || history.length === 0) return '';

        // Older saves can contain more than one record for a week. Keep the
        // latest snapshot for each week so the chart has one visible iteration
        // per calendar week and never appears capped or duplicated.
        var historyByWeek = {};
        for (var hi = 0; hi < history.length; hi++) historyByWeek[history[hi].week] = history[hi];
        history = Object.keys(historyByWeek).map(function(week) { return historyByWeek[week]; });

        // Sort history by week ascending
        history.sort(function(a, b) { return a.week - b.week; });
        var currentWeek = Number(gameData.currentWeek) || 0;
        var publishedAverage = this.getPublishedAverage(target);
        if (publishedAverage) {
            var currentIndex = history.findIndex(function(entry) { return Number(entry.week) === currentWeek; });
            var currentPoint = { week: currentWeek, date: this._weekStartDate(currentWeek), avg: Object.assign({}, publishedAverage) };
            if (currentIndex >= 0) history[currentIndex] = currentPoint;
            else history.push(currentPoint);
            history.sort(function(a, b) { return a.week - b.week; });
        }

        // Active ballot parties for this target
        var ballotParties = ['D', 'R'];
        var tpCodes = ['G', 'L', 'I', 'PSL'];
        for (var t = 0; t < tpCodes.length; t++) {
            var tpc = tpCodes[t];
            if (Utils.isPartyOnBallot(tpc, target)) {
                ballotParties.push(tpc);
            }
        }

        var colors = {
            'D': '#00AEF3',
            'R': '#E81B23',
            'G': '#2ecc71',
            'L': '#ff9f43',
            'I': '#a55eea',
            'PSL': '#ff5252'
        };

        if(typeof PrimaryNative!=='undefined'&&PrimaryNative.active()){
            var focusedP = (typeof PrimaryNative.getFocusedParty === 'function') ? PrimaryNative.getFocusedParty() : (PrimaryCampaign.state() ? PrimaryCampaign.state().playerParty : 'D');
            ballotParties=PrimaryCampaign.roster(focusedP,true).map(function(a){colors[a.id]=a.color;return a.id;});
        }
        var lastAvg = history[history.length - 1].avg;
        var allP = ballotParties.filter(function(key) {
            return key !== 'Undecided' && history.some(function(row) { return Number(row.avg[key]) > 0.05; });
        });
        var width = 760, height = 280, pad = {top: 18, right: 22, bottom: 36, left: 48};
        var chartW = width - pad.left - pad.right, chartH = height - pad.top - pad.bottom;
        var maxValue = 0;
        history.forEach(function(row) { allP.forEach(function(key) { maxValue = Math.max(maxValue, Number(row.avg[key]) || 0); }); });
        var maxY = maxValue ? Math.min(100, Math.ceil(maxValue * 1.06 * 10) / 10) : 50;
        function x(i) { return pad.left + (history.length === 1 ? chartW / 2 : i * chartW / (history.length - 1)); }
        function y(v) { return pad.top + chartH * (1 - Math.max(0, Number(v) || 0) / maxY); }
        function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
        function name(key) {
            if (isPrimaryMode && typeof PrimaryCampaign !== 'undefined') { var actor = PrimaryCampaign.actor(key); if (actor) return actor.candidate.name; }
            return Utils.getCandidateLastName(key) + ' (' + key + ')';
        }
        var html = '<section class="poll-chart"><div class="poll-chart-heading"><div><span class="poll-eyebrow">THE TREND</span><h3>Polling average over time</h3></div><span class="poll-chart-hint">Select a candidate to show or hide their line</span></div><div class="poll-legend">';
        allP.forEach(function(key, idx) {
            html += '<button type="button" class="poll-legend-item" aria-pressed="true" onclick="Polling.toggleChartSeries(this,' + idx + ')"><span class="poll-legend-dot" style="background:' + esc(colors[key] || '#9ca3af') + '"></span><span>' + esc(name(key)) + '</span><strong>' + (Number(lastAvg[key]) || 0).toFixed(1) + '%</strong></button>';
        });
        html += '</div><div class="poll-chart-scroll"><svg class="poll-chart-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Weekly polling averages, percentage of respondents">';
        for (var tick = 0; tick <= 4; tick++) {
            var value = maxY * tick / 4, gy = y(value);
            html += '<line class="poll-grid" x1="' + pad.left + '" x2="' + (width-pad.right) + '" y1="' + gy + '" y2="' + gy + '"></line><text class="poll-axis" x="' + (pad.left-9) + '" y="' + (gy+4) + '" text-anchor="end">' + Number(value.toFixed(1)) + '%</text>';
        }
        allP.forEach(function(key, idx) {
            var color = colors[key] || '#9ca3af';
            var points = history.map(function(row, i) { return x(i).toFixed(1) + ',' + y(row.avg[key]).toFixed(1); }).join(' ');
            html += '<g class="poll-series" data-series="' + idx + '"><polyline points="' + points + '" fill="none" stroke="' + esc(color) + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>';
            history.forEach(function(row,i) {
                var val = (Number(row.avg[key]) || 0).toFixed(1), week = row.week < 0 ? 'Pre-campaign' : 'Week ' + row.week;
                var info = '<strong>' + esc(name(key)) + ' · ' + val + '%</strong><br>' + esc(week) + ' · ' + esc(row.date || '');
                var encoded = encodeURIComponent(info).replace(/'/g, '%27');
                html += '<circle class="poll-point" cx="' + x(i).toFixed(1) + '" cy="' + y(row.avg[key]).toFixed(1) + '" r="5" fill="' + esc(color) + '" tabindex="0" aria-label="' + esc(name(key) + ', ' + val + ' percent, ' + week) + '" onmouseenter="Polling.showChartTooltip(event,\'' + encoded + '\')" onmousemove="Polling.moveChartTooltip(event)" onmouseleave="Polling.hideChartTooltip()" onfocus="Polling.showChartTooltip(event,\'' + encoded + '\')" onblur="Polling.hideChartTooltip()"></circle>';
            });
            html += '</g>';
        });
        var labelEvery = Math.max(1, Math.ceil(history.length / 9));
        history.forEach(function(row,i) { if (i % labelEvery === 0 || i === history.length-1) html += '<text class="poll-axis" text-anchor="middle" x="' + x(i).toFixed(1) + '" y="' + (height-9) + '">' + (row.week < 0 ? 'Pre' : 'W' + row.week) + '</text>'; });
        return html + '</svg></div><div id="chart-hover-tooltip" class="poll-tooltip" role="tooltip"></div></section>';
    },

    toggleChartSeries: function(button, index) {
        var active = button.getAttribute('aria-pressed') === 'true';
        button.setAttribute('aria-pressed', String(!active));
        var chart = button.closest('.poll-chart');
        var series = chart && chart.querySelector('[data-series="' + index + '"]');
        if (series) series.style.display = active ? 'none' : '';
        this.hideChartTooltip();
    },

    showChartTooltip: function(event, encodedHtml) {
        var tt = document.getElementById('chart-hover-tooltip');
        if (!tt) return;
        tt.innerHTML = decodeURIComponent(encodedHtml);
        tt.style.display = 'block';
        this.moveChartTooltip(event);
    },
    moveChartTooltip: function(event) {
        var tt = document.getElementById('chart-hover-tooltip');
        if (!tt) return;
        var rect = event.target.getBoundingClientRect();
        var px = event.clientX || rect.left, py = event.clientY || rect.top;
        tt.style.left = Math.max(8, Math.min(window.innerWidth - tt.offsetWidth - 8, px + 14)) + 'px';
        tt.style.top = Math.max(8, Math.min(window.innerHeight - tt.offsetHeight - 8, py + 14)) + 'px';
    },
    hideChartTooltip: function() {
        var tt = document.getElementById('chart-hover-tooltip');
        if (tt) tt.style.display = 'none';
    },

    escapeModalText: function(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function(c) {
            return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
        });
    },

    changeModalLocation: function(target) {
        this.openPollsModal(target, true);
        var selector = document.getElementById('poll-location-select');
        if (selector) selector.focus();
    },

    filterModalPollsters: function() {
        var content = document.getElementById('polls-history-content');
        if (!content) return;
        var selected = {};
        content.querySelectorAll('.pollster-filter-checkbox').forEach(function(box) { selected[box.value] = box.checked; });
        var shown = 0, cards = content.querySelectorAll('.poll-survey');
        cards.forEach(function(card) { var visible = !!selected[card.dataset.pollsterIndex]; card.hidden = !visible; if (visible) shown++; });
        var status = document.getElementById('poll-filter-status');
        if (status) status.textContent = 'Showing ' + shown + ' of ' + cards.length + ' polls';
        var empty = document.getElementById('poll-filter-empty');
        if (empty) empty.hidden = shown !== 0;
    },

    setAllModalPollsters: function(checked) {
        var content = document.getElementById('polls-history-content');
        if (!content) return;
        content.querySelectorAll('.pollster-filter-checkbox').forEach(function(box) { box.checked = checked; });
        this.filterModalPollsters();
    },

    closePollsModal: function() {
        var modal = document.getElementById('polls-history-modal');
        if (modal) modal.classList.add('hidden');
        if (this._modalKeyHandler) document.removeEventListener('keydown', this._modalKeyHandler);
        this._modalKeyHandler = null;
        if (this._modalReturnFocus && typeof this._modalReturnFocus.focus === 'function') this._modalReturnFocus.focus();
        this._modalReturnFocus = null;
    },

    openPollsModal: function(target, isLocationChange) {
        // Debounce protection for rapid pointerdown + click
        var now = Date.now();
        if (!isLocationChange && this._lastOpenTime && (now - this._lastOpenTime < 250) && this._lastOpenTarget === target) {
            return;
        }
        this._lastOpenTime = now;
        this._lastOpenTarget = target;

        if (!target) target = (typeof gameData !== 'undefined' && (gameData.electionSelectedState || gameData.selectedState)) ? (gameData.electionSelectedState || gameData.selectedState) : 'USA';

        // Opening the history view is also a safe repair point for campaigns
        // created before weekly polling was made idempotent. The modal should
        // never show a launch-week-only chart simply because an earlier weekly
        // subsystem interrupted the normal refresh path.
        var currentWeek = (typeof gameData !== 'undefined' && gameData.currentWeek !== undefined)
            ? Number(gameData.currentWeek) : 0;
        if (!isLocationChange && typeof this.ensureWeeklyHistoryThrough === 'function' && isFinite(currentWeek) && currentWeek > 0) {
            this.ensureWeeklyHistoryThrough(currentWeek, false);
        }
        
        var modal = document.getElementById('polls-history-modal');
        var title = document.getElementById('polls-history-title');
        var content = document.getElementById('polls-history-content');
        
        if (!modal || !content) {
            console.warn('Polls modal elements not found!');
            return;
        }
        
        if (!isLocationChange) this._modalReturnFocus = document.activeElement;
        var isNational = (target === 'USA');
        var locationName = isNational ? 'NATIONAL' : ((typeof STATES !== 'undefined' && STATES[target]) ? STATES[target].name.toUpperCase() : target.toUpperCase());
        var isPrimaryMode = typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active();
        var focusedP = isPrimaryMode ? ((typeof PrimaryNative.getFocusedParty === 'function') ? PrimaryNative.getFocusedParty() : 'D') : null;
        if (isPrimaryMode) {
            var partyName = (typeof PARTIES !== 'undefined' && PARTIES[focusedP]) ? PARTIES[focusedP].name : focusedP;
            title.innerText = locationName + ' · ' + partyName.toUpperCase() + ' PRIMARY POLLING';
        } else {
            title.innerText = locationName + ' POLLING HISTORY';
        }
        
        // For national view: only show national-flagged polls; for state: show all polls for that state
        var allPolls = (gameData.pollingHistory && gameData.pollingHistory[target]) ? gameData.pollingHistory[target] : [];
        var polls = isNational
            ? allPolls.filter(function(p) { return p.isNational === true || p.isNational === undefined; })
            : allPolls;
        if (isPrimaryMode) {
            polls = polls.filter(function(p) { return p.party === focusedP; });
        }
        
        var histKey = isPrimaryMode ? (target + '|' + focusedP) : target;
        var averageHistory = (gameData.weeklyAverageHistory && (gameData.weeklyAverageHistory[histKey] || (!isPrimaryMode ? gameData.weeklyAverageHistory[target] : []))) || [];
        var esc = this.escapeModalText;
        var options = '<option value="USA"' + (isNational ? ' selected' : '') + '>National</option>';
        Object.keys(STATES).sort(function(a,b) { return STATES[a].name.localeCompare(STATES[b].name); }).forEach(function(code) {
            options += '<option value="' + esc(code) + '"' + (code === target ? ' selected' : '') + '>' + esc(STATES[code].name) + '</option>';
        });
        var controls = '<div class="poll-explorer-toolbar"><div><span class="poll-eyebrow">POLLING EXPLORER</span><p>Compare the published trend and individual surveys.</p></div><label for="poll-location-select">Location<select id="poll-location-select" onchange="Polling.changeModalLocation(this.value)">' + options + '</select></label></div>';
        if (polls.length === 0 && averageHistory.length === 0 && !this.getPublishedAverage(target)) {
            content.innerHTML = controls + '<div class="poll-explorer-empty">No polling data available for this location yet.</div>';
        } else {
            // Build Top-2 focused trend chart SVG with single-candidate hover dots
            var chartHtml = this.renderPollingChartSVG(target);
            
            // Sort by the displayed release date, newest first. Week is only a
            // deterministic fallback for older records without a date.
            var pollTimestamp = function(poll) {
                var parsed = poll && poll.date ? Date.parse(poll.date) : NaN;
                if (isFinite(parsed)) return parsed;
                return Number(poll && poll.week || 0) * 7 * 24 * 60 * 60 * 1000;
            };
            var sortedPolls = polls.slice().sort(function(a, b) {
                var delta = pollTimestamp(b) - pollTimestamp(a);
                return delta || (Number(b.week || 0) - Number(a.week || 0));
            });
            var currentWeek = (typeof gameData !== 'undefined' && gameData.currentWeek !== undefined) ? Number(gameData.currentWeek) : 0;
            var html = chartHtml;
            var published = this.getPublishedAverage(target);
            var isPrimaryMode = typeof PrimaryNative !== 'undefined' && PrimaryNative.active && PrimaryNative.active();
            if (published) {
                if (isPrimaryMode && typeof PrimaryCampaign !== 'undefined') {
                    var pPubKeys = Object.keys(published).filter(function(k){return k!=='Undecided';}).sort(function(a,b){return (published[b]||0)-(published[a]||0);});
                    var pLeader = pPubKeys[0], pRunner = pPubKeys[1];
                    var pLeaderActor = PrimaryCampaign.actor(pLeader);
                    var pMargin = (published[pLeader] || 0) - (published[pRunner] || 0);
                    var pLeaderName = pLeaderActor ? pLeaderActor.candidate.name : (pLeader || 'Leader');
                    var pMarginLabel = Math.abs(pMargin) < 0.05 ? 'Tied' : (pLeaderName + ' +' + Math.abs(pMargin).toFixed(1));
                    var pSharesHtml = pPubKeys.slice(0, 4).map(function(k){
                        var act = PrimaryCampaign.actor(k);
                        return '<span style="color:' + (act ? act.color : '#fff') + '">' + (act ? act.candidate.name : k) + ' ' + (published[k]||0).toFixed(1) + '%</span>';
                    }).join('') + '<span>Undecided ' + (Number(published.Undecided)||0).toFixed(1) + '%</span>';
                    html = '<div class="polling-published-summary"><div><span class="polling-published-kicker">PUBLISHED WEEK ' + currentWeek + ' AVERAGE</span><strong>' + pMarginLabel + '</strong></div>' +
                        '<div class="polling-published-shares">' + pSharesHtml + '</div></div>' + chartHtml;
                } else {
                    var dShare = Number(published.D) || 0;
                    var rShare = Number(published.R) || 0;
                    var undecidedShare = Number(published.Undecided) || 0;
                    var margin = dShare - rShare;
                    var marginLabel = Math.abs(margin) < 0.05 ? 'Tied' : (margin > 0 ? 'D +' : 'R +') + Math.abs(margin).toFixed(1);
                    html = '<div class="polling-published-summary"><div><span class="polling-published-kicker">PUBLISHED WEEK ' + currentWeek + ' AVERAGE</span><strong>' + marginLabel + ' margin</strong></div>' +
                        '<div class="polling-published-shares"><span>D ' + dShare.toFixed(1) + '%</span><span>R ' + rShare.toFixed(1) + '%</span><span>Undecided ' + undecidedShare.toFixed(1) + '%</span></div></div>' + chartHtml;
                }
            }
            var hasCurrentWeekPoll = polls.some(function(poll) { return Number(poll.week) === currentWeek; });
            var hasCurrentWeekAverage = averageHistory.some(function(entry) { return Number(entry.week) === currentWeek; });
            if (!hasCurrentWeekPoll && hasCurrentWeekAverage) html += '<div style="color:#aaa; text-align:center; padding: 8px 0 14px;">No new survey was conducted this week; the chart shows the carried-forward polling average.</div>';
            
            html += '<p class="polling-chart-note">The current chart point and the sidebar use the same published weekly average. Individual survey cards below may differ from that average and remain sorted by release date.</p>';
            html += '<div class="poll-results-heading"><div><span class="poll-eyebrow">THE SURVEYS</span><h3>Individual polls</h3></div><span id="poll-filter-status" role="status" aria-live="polite">Showing ' + sortedPolls.length + ' of ' + sortedPolls.length + ' polls</span></div>';
            var pollsters = Array.from(new Set(sortedPolls.map(function(p) { return String(p.pollster || 'Unknown pollster'); }))).sort(function(a,b) { return a.localeCompare(b); });
            if (pollsters.length) {
                html += '<details class="poll-filter-panel"><summary>Filter pollsters <span>Show or hide surveys</span></summary><div class="poll-filter-body"><p>Filters change the survey list only. The published average and trend remain unchanged.</p><div class="poll-filter-actions"><button type="button" onclick="Polling.setAllModalPollsters(true)">Select all</button><button type="button" onclick="Polling.setAllModalPollsters(false)">Clear all</button></div><fieldset><legend>Pollsters</legend><div class="poll-filter-options">';
                pollsters.forEach(function(name, index) { html += '<label><input class="pollster-filter-checkbox" type="checkbox" value="' + index + '" checked onchange="Polling.filterModalPollsters()"><span>' + esc(name) + '</span></label>'; });
                html += '</div></fieldset></div></details><p id="poll-filter-empty" class="poll-explorer-empty" hidden>No polls match your pollster selection.</p>';
            }
            for (var i = 0; i < sortedPolls.length; i++) {
                var p = sortedPolls[i];
                var pollWeek = Number(p.week);
                var pollWeekLabel = pollWeek < 0 ? 'Pre-Campaign' : 'Week ' + pollWeek;
                var dateStr = pollWeekLabel + ' · ' + (p.date ? p.date : this._weekStartDate(pollWeek));
                var sampleStr = p.sampleSize ? 'n=' + p.sampleSize.toLocaleString() : '';
                if (p.sampleType) {
                    sampleStr += ' ' + p.sampleType;
                }
                if (p.lvModel && p.lvModel !== 'Registered Voters') {
                    sampleStr += ' (' + p.lvModel + ')';
                }
                
                // Sort poll candidates by vote share descending (Leader farthest to the left)
                var pollCands = [];
                var pollKeys = Object.keys(p.poll);
                for (var pk = 0; pk < pollKeys.length; pk++) {
                    var k = pollKeys[pk];
                    if (k === 'Undecided') continue;
                    var val = p.poll[k];
                    if (val > 0.05 && (isPrimaryMode || Utils.isPartyOnBallot(k, target))) {
                        pollCands.push({ party: k, pct: val });
                    }
                }
                pollCands.sort(function(a, b) { return b.pct - a.pct; });

                var leaderParty = pollCands.length > 0 ? pollCands[0].party : 'D';
                var leaderColor = '#aaa';
                if (isPrimaryMode && typeof PrimaryCampaign !== 'undefined') {
                    var leadActor = PrimaryCampaign.actor(leaderParty);
                    leaderColor = leadActor ? leadActor.color : '#aaa';
                } else {
                    leaderColor = (typeof PARTIES !== 'undefined' && PARTIES[leaderParty] && PARTIES[leaderParty].color) ? PARTIES[leaderParty].color : '#aaa';
                }

                html += '<article class="poll-survey" data-pollster-index="' + pollsters.indexOf(String(p.pollster || 'Unknown pollster')) + '" style="--poll-leader:' + leaderColor + '">';
                
                // Top row: Pollster name and date/sample
                html += '<div class="poll-survey-header">';
                html +=   '<b class="pollster-name">' + esc(p.pollster || 'Unknown pollster') + '</b>';
                html +=   '<span class="poll-survey-meta">' + dateStr + (sampleStr ? ' &middot; ' + sampleStr : '') + '</span>';
                html += '</div>';

                // Candidate cards row: Candidate pic & names side by side, leader farthest left & highlighted
                html += '<div class="poll-survey-candidates">';
                
                for (var cIdx = 0; cIdx < pollCands.length; cIdx++) {
                    var pItem = pollCands[cIdx];
                    var isLeader = (cIdx === 0);
                    var pColor = '#888';
                    var lastName = '';
                    var candObj = null;

                    if (isPrimaryMode && typeof PrimaryCampaign !== 'undefined') {
                        var pActor = PrimaryCampaign.actor(pItem.party);
                        if (pActor) {
                            candObj = pActor.candidate;
                            pColor = pActor.color;
                            lastName = pActor.candidate.name;
                        } else {
                            lastName = pItem.party;
                        }
                    } else {
                        pColor = (typeof PARTIES !== 'undefined' && PARTIES[pItem.party] && PARTIES[pItem.party].color) ? PARTIES[pItem.party].color : '#888';
                        lastName = Utils.getCandidateLastName(pItem.party);
                        if (typeof gameData !== 'undefined') {
                            if (gameData.selectedParty === pItem.party && gameData.candidate) candObj = gameData.candidate;
                            else if (pItem.party === 'D' && gameData.demTicket) candObj = gameData.demTicket.pres;
                            else if (pItem.party === 'R' && gameData.repTicket) candObj = gameData.repTicket.pres;
                            else if (gameData.thirdTickets && gameData.thirdTickets[pItem.party]) candObj = gameData.thirdTickets[pItem.party].pres;
                        }
                    }

                    var imgSrc = (candObj && candObj.img) ? candObj.img : 'images/scenario.jpg';
                    html += '<div class="poll-candidate' + (isLeader ? ' is-leader' : '') + '" style="--candidate-color:' + pColor + '">';
                    html += '<img src="' + imgSrc + '" onerror="this.src=\'images/scenario.jpg\'" alt="">';
                    html += '<span class="poll-candidate-name">' + lastName + '</span><strong>' + pItem.pct.toFixed(1) + '%</strong>';
                    html += '</div>';
                }

                if (p.poll.Undecided !== undefined && p.poll.Undecided > 0) {
                    html += '<div class="poll-survey-undecided">Undecided <strong>' + p.poll.Undecided.toFixed(1) + '%</strong></div>';
                }

                html += '</div>';
                html += '</article>';
            }
            content.innerHTML = controls + html;
        }
        
        modal.classList.remove('hidden');
        if (!isLocationChange) {
            var self = this;
            if (this._modalKeyHandler) document.removeEventListener('keydown', this._modalKeyHandler);
            this._modalKeyHandler = function(event) {
                if (event.key === 'Escape') { event.preventDefault(); self.closePollsModal(); }
                if (event.key !== 'Tab') return;
                var nodes = Array.prototype.filter.call(modal.querySelectorAll('button, select, input, summary, [tabindex="0"]'), function(node) { return !node.disabled && node.getClientRects().length; });
                if (!nodes.length) return;
                if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes[nodes.length-1].focus(); }
                else if (!event.shiftKey && document.activeElement === nodes[nodes.length-1]) { event.preventDefault(); nodes[0].focus(); }
            };
            document.addEventListener('keydown', this._modalKeyHandler);
            var locationSelect = document.getElementById('poll-location-select');
            if (locationSelect && locationSelect.focus) locationSelect.focus();
        }
    },

    computeBlendedEstimate: function(stateOrCode, currentWeek) {
        var stateObj = (typeof stateOrCode === 'string')
            ? ((gameData && gameData.states) ? gameData.states[stateOrCode] : (typeof STATES !== 'undefined' ? STATES[stateOrCode] : null))
            : stateOrCode;
            
        var tauPoll = (stateObj && stateObj.pollWeightTotal !== undefined) ? stateObj.pollWeightTotal : 0;
        var pollAverage = (stateObj && stateObj.pollAverage !== undefined) ? stateObj.pollAverage : 0.5;
        
        var maxWeeks = (typeof FUNDAMENTALS_CONFIG !== 'undefined' && FUNDAMENTALS_CONFIG.CAMPAIGN_LENGTH_WEEKS)
            ? FUNDAMENTALS_CONFIG.CAMPAIGN_LENGTH_WEEKS : 18;
        var fraction = Math.min(1, Math.max(0, (currentWeek !== undefined ? currentWeek : (gameData.currentWeek || 0)) / maxWeeks));
        
        var tauPriorInitial = (stateObj && stateObj.fundamentals && stateObj.fundamentals.tauPrior !== undefined)
            ? stateObj.fundamentals.tauPrior
            : ((typeof FUNDAMENTALS_CONFIG !== 'undefined') ? FUNDAMENTALS_CONFIG.TAU_PRIOR_INITIAL : 8.0);
        var tauPrior = tauPriorInitial * (1 - fraction);
        
        var thetaFundamentals = (stateObj && stateObj.fundamentals && stateObj.fundamentals.thetaFundamentals !== undefined)
            ? stateObj.fundamentals.thetaFundamentals
            : 0.5;
            
        if (tauPrior + tauPoll <= 0) return clamp(thetaFundamentals, 0, 1);
        var blended = (tauPrior * thetaFundamentals + tauPoll * pollAverage) / (tauPrior + tauPoll);
        return clamp(blended, 0, 1);
    }
};
