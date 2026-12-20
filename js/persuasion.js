/* ============================================
   DECISION 2028 - CAMPAIGN PERSUASION SYSTEM
   ============================================ */

var Persuasion = {
    getStateCounties: function(stateCode) {
        if (!Counties || !Counties.countyData) return [];
        Counties.byState = Counties.byState || {};
        if (!Counties.byState[stateCode]) {
            Counties.byState[stateCode] = [];
            for (var f in Counties.countyData) {
                if (Counties.countyData[f].s === stateCode) {
                    Counties.byState[stateCode].push(Counties.countyData[f]);
                }
            }
        }
        return Counties.byState[stateCode];
    },
    
    // Calculate issue importance for a group (converts priority array to weight)
    getGroupIssueImportance: function(groupId, issueId) {
        if (!INTEREST_GROUPS[groupId] || !INTEREST_GROUPS[groupId].priorities) {
            return 0;
        }
        
        var priorities = INTEREST_GROUPS[groupId].priorities;
        var index = priorities.indexOf(issueId);
        
        if (index === -1) {
            return 0.2;  // Low importance for non-priority issues
        }
        
        // Convert priority rank to importance weight (0 to 1.5)
        // First priority: 1.5, Second: 1.2, Third: 0.9
        if (index === 0) return 1.5;
        if (index === 1) return 1.2;
        if (index === 2) return 0.9;
        return 0.5;  // Lower priorities
    },
    
    // Calculate alignment between candidate and group on an issue
    // Returns value in [-1, +1] where +1 is perfect alignment, -1 is opposite
    calculateAlignment: function(candidateId, groupId, issueId) {
        // Get candidate position on issue (-10 to +10)
        var candidatePos = (CANDIDATE_POSITIONS[candidateId] && CANDIDATE_POSITIONS[candidateId][issueId]) || 0;
        
        // Estimate group position from their baseline lean
        // Groups with negative baseline (D-leaning) prefer negative positions
        // Groups with positive baseline (R-leaning) prefer positive positions
        var groupBaseline = INTEREST_GROUPS[groupId] ? INTEREST_GROUPS[groupId].baseline : 0;
        
        // Scale group baseline to issue position range
        var groupPos = groupBaseline * 1.2;  // Approximate group position
        
        // Calculate difference
        var diff = Math.abs(candidatePos - groupPos);
        var range = 20;  // Position range is -10 to +10
        
        // Convert to alignment: 1 = perfect match, 0 = neutral, -1 = opposite
        var alignment = 1 - (diff / range);
        
        // Clamp to [-1, 1]
        return Math.max(-1, Math.min(1, alignment));
    },
    
    // Calculate saturation factor for diminishing returns
    // pressure: cumulative intensity from all actions this turn on same state+issue
    calculateSaturationFactor: function(pressure) {
        return 1 / (1 + pressure * PERSUASION_CONSTANTS.PRESSURE_SCALAR);
    },

    // v2: Intensity scaling — diminishing returns on higher intensity levels
    getEffectiveIntensity: function(intensity) {
        if (typeof PERSUASION_CONSTANTS.INTENSITY_MULTIPLIERS !== 'undefined') {
            return PERSUASION_CONSTANTS.INTENSITY_MULTIPLIERS[intensity] || intensity;
        }
        if (intensity === 2) return 1.7;
        if (intensity === 3) return 2.2;
        return 1.0;
    },

    // v2: Get issue fatigue multiplier for a state+issue combo
    getIssueFatigueMultiplier: function(stateCode, issueId) {
        if (!gameData.issueFatigueMap || !gameData.issueFatigueMap[stateCode]) return 1.0;
        var weeks = gameData.issueFatigueMap[stateCode][issueId] || 0;
        if (weeks >= 5) return 0.50;
        if (weeks >= 3) return 0.70;
        return 1.0;
    },

    // v2: Track issue fatigue per state
    trackIssueFatigue: function(stateCode, issueId) {
        if (!gameData.issueFatigueMap) gameData.issueFatigueMap = {};
        if (!gameData.issueFatigueMap[stateCode]) gameData.issueFatigueMap[stateCode] = {};
        gameData.issueFatigueMap[stateCode][issueId] = (gameData.issueFatigueMap[stateCode][issueId] || 0) + 1;
    },

    // v2: Check turn budget constraints
    checkTurnBudget: function(action) {
        if (action.type === 'DEBATE_PREP' || typeof TURN_BUDGET === 'undefined') return true;
        // Check max states per turn
        if (!gameData.turnStatesUsed) gameData.turnStatesUsed = [];
        if (gameData.turnStatesUsed.indexOf(action.state) === -1) {
            if (gameData.turnStatesUsed.length >= TURN_BUDGET.MAX_STATES_PER_TURN) {
                Utils.showToast('Maximum ' + TURN_BUDGET.MAX_STATES_PER_TURN + ' states per turn!');
                return false;
            }
        }
        // Check max same action type per state
        if (!gameData.turnActionCounts) gameData.turnActionCounts = {};
        var key = action.state + '_' + action.type;
        var count = gameData.turnActionCounts[key] || 0;
        if (count >= TURN_BUDGET.MAX_SAME_ACTION_PER_STATE) {
            Utils.showToast('Max ' + TURN_BUDGET.MAX_SAME_ACTION_PER_STATE + ' of same action per state!');
            return false;
        }
        return true;
    },
    
    // Queue a campaign action (doesn't apply immediately)
    queueAction: function(action) {
        // Validate action structure
        if (!action.type || (!action.state && action.type !== 'DEBATE_PREP')) {
            console.error('Invalid action structure:', action);
            return false;
        }

        // v2: Turn budget enforcement
        if (!this.checkTurnBudget(action)) {
            return false;
        }
        
        // Check if we have resources
        if (action.cost && action.cost.funds) {
            if (gameData.funds < action.cost.funds) {
                Utils.showToast("Not enough funds!");
                return false;
            }
        }
        
        if (action.cost && action.cost.energy) {
            if (gameData.energy < action.cost.energy) {
                Utils.showToast("Not enough energy!");
                return false;
            }
        }
        
        // Deduct resources immediately (but don't apply persuasion effects)
        if (action.cost) {
            if (action.cost.funds) gameData.funds -= action.cost.funds;
            if (action.cost.energy) gameData.energy -= action.cost.energy;
        }
        
        // Track turn budget
        if (!gameData.turnStatesUsed) gameData.turnStatesUsed = [];
        if (action.type !== 'DEBATE_PREP' && gameData.turnStatesUsed.indexOf(action.state) === -1) {
            gameData.turnStatesUsed.push(action.state);
        }
        if (!gameData.turnActionCounts) gameData.turnActionCounts = {};
        var budgetKey = action.state + '_' + action.type;
        gameData.turnActionCounts[budgetKey] = (gameData.turnActionCounts[budgetKey] || 0) + 1;

        // Track physical visits for Surrogate exclusion
        if (action.type === 'SPEECH' || action.type === 'RALLY') {
            if (!gameData.visitedStatesThisTurn) gameData.visitedStatesThisTurn = [];
            if (gameData.visitedStatesThisTurn.indexOf(action.state) === -1) {
                gameData.visitedStatesThisTurn.push(action.state);
            }
        }

        // Add to queue
        gameData.pendingActions.push(action);
        
        // Update UI
        Campaign.updateHUD();
        
        return true;
    },
    
    // Apply all queued actions to county margins
    applyQueuedActions: function() {
        if (!gameData.pendingActions || gameData.pendingActions.length === 0) {
            return;
        }
        
        console.log('Applying ' + gameData.pendingActions.length + ' queued campaign actions...');
        
        // Reset turn pressure tracking
        gameData.turnPressure = {};
        
        // Process each action
        for (var i = 0; i < gameData.pendingActions.length; i++) {
            var action = gameData.pendingActions[i];
            
            if (action.type === 'AD') {
                this.applyAdAction(action);
            } else if (action.type === 'SPEECH') {
                this.applySpeechAction(action);
            } else if (action.type === 'RALLY') {
                this.applyRallyAction(action);
            } else if (action.type === 'FIELD') {
                this.applyFieldAction(action);
            } else if (action.type === 'DIGITAL') {
                this.applyDigitalAction(action);
            } else if (action.type === 'SURROGATE') {
                this.applySurrogateAction(action);
            } else if (action.type === 'DEBATE_PREP') {
                this.applyDebatePrepAction(action);
            } else if (action.type === 'OPPO_RESEARCH') {
                this.applyOppoResearchAction(action);
            }
            var labels={RALLY:'held a rally',SPEECH:'gave a campaign speech',AD:'ran an advertisement',FIELD:'conducted field organizing',DIGITAL:'ran digital outreach',SURROGATE:'sent a surrogate'};
            if(labels[action.type]){var place=STATES[action.state]&&STATES[action.state].name||action.state||'the campaign trail';Utils.addLog((gameData.candidate&&gameData.candidate.name||'The campaign')+' '+labels[action.type]+' in '+place+(action.issueId?' on '+action.issueId:'')+'.');}
        }
        
        // v1 Spec Ticket 13: Spatial Autocorrelation for County Results
        if (typeof Spatial !== 'undefined' && typeof Counties !== 'undefined' && Counties.countyData) {
            var countyList = [];
            for (var fipsKey in Counties.countyData) {
                var cObj = Counties.countyData[fipsKey];
                if (cObj && cObj.v) {
                    cObj.fips = cObj.fips || fipsKey.padStart(5, '0');
                    cObj.rawSwing = (cObj.v.D || 0) - (cObj.v.R || 0);
                    countyList.push(cObj);
                }
            }
            if (countyList.length > 0) {
                Spatial.applySpatialSmoothing(countyList);
                for (var j = 0; j < countyList.length; j++) {
                    var c = countyList[j];
                    if (c.finalSwing !== undefined && c.v) {
                        var totalDR = (c.v.D || 0) + (c.v.R || 0);
                        if (totalDR > 0) {
                            c.v.D = clamp((totalDR + c.finalSwing) / 2, 0, totalDR);
                            c.v.R = clamp((totalDR - c.finalSwing) / 2, 0, totalDR);
                        }
                    }
                }
            }
        }
        
        // Update all state margins from county data
        for (var code in gameData.states) {
            if (typeof Counties !== 'undefined') {
                Counties.updateStateFromCounties(code);
            }
        }

        if (typeof recomputeInterestGroupSupport === 'function') {
            recomputeInterestGroupSupport();
        }
        
        // Clear queue
        gameData.pendingActions = [];
        
        // Update map colors
        if (typeof Campaign !== 'undefined') {
            Campaign.colorMap();
        }
        
        console.log('✓ Queued actions applied');
    },
    
    // Apply an AD action (statewide effect)
    applyAdAction: function(action) {
        var stateCode = action.state;
        var issueId = action.issueId;
        var intensity = action.intensity || 1;
        Favorability.ad({sponsorId:gameData.candidate.id,type:'issue',stateCode:stateCode,exposure:intensity});

        if (typeof updateMessagingConsistency === 'function') {
            updateMessagingConsistency(issueId, intensity);
        }
        if (typeof recordPlayerPressure === 'function') {
            recordPlayerPressure(stateCode, 'AD', intensity);
        }
        
        // Get state FIPS for county iteration
        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips || !Counties || !Counties.countyData) return;
        
        // Track pressure for this state+issue
        var pressureKey = stateCode + '_' + issueId;
        gameData.turnPressure[pressureKey] = (gameData.turnPressure[pressureKey] || 0) + intensity;
        var saturation = this.calculateSaturationFactor(gameData.turnPressure[pressureKey]);
        
        // Apply to all counties in the state
        var stateCounties = this.getStateCounties(stateCode);
        for (var ci = 0; ci < stateCounties.length; ci++) {
            var county = stateCounties[ci];
            var delta = this.calculateCountyPersuasion(
                county, issueId, intensity, 
                PERSUASION_CONSTANTS.BASE_PERSUASION_AD,
                saturation, false  // not localized
            );
            this.applyMarginShift(county, delta);
            this.applyTurnoutBoost(county, PERSUASION_CONSTANTS.AD_TURNOUT_BOOST);
        }
        
        // Update interest group turnout propensity for aligned groups
        if (typeof updateGroupTurnoutFromIssue !== 'undefined') {
            updateGroupTurnoutFromIssue(issueId, gameData.selectedParty, intensity);
        }
        this.applyIssueGroupMomentum(issueId, intensity, 0.18);
        this.recordAppliedActionMetric(action, {
            issueId: issueId,
            turnoutKey: issueId,
            turnoutDelta: PERSUASION_CONSTANTS.AD_TURNOUT_BOOST * intensity,
            spend: action.cost && action.cost.funds ? action.cost.funds : 0
        });
    },
    
    // Apply a SPEECH action (county-specific with statewide effect)
    applySpeechAction: function(action) {
        var stateCode = action.state;
        var countyId = action.countyId;
        var issueId = action.issueId;
        var intensity = action.intensity || 1;

        if (typeof updateMessagingConsistency === 'function') {
            updateMessagingConsistency(issueId, intensity);
        }
        if (typeof recordPlayerPressure === 'function') {
            recordPlayerPressure(stateCode, 'SPEECH', intensity);
        }
        
        // Get state FIPS
        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips || !Counties || !Counties.countyData) return;
        
        // Track pressure
        var pressureKey = stateCode + '_' + issueId;
        gameData.turnPressure[pressureKey] = (gameData.turnPressure[pressureKey] || 0) + (intensity * 0.7);  // Speech has 70% pressure of ads
        var saturation = this.calculateSaturationFactor(gameData.turnPressure[pressureKey]);
        
        // Apply to all counties in the state
        var stateCounties = this.getStateCounties(stateCode);
        for (var ci = 0; ci < stateCounties.length; ci++) {
            var county = stateCounties[ci];
            var paddedFips = String(county.fips || '').padStart(5, '0');
            var isLocalCounty = (paddedFips === countyId);
            
            // Calculate persuasion delta
            var delta = this.calculateCountyPersuasion(
                county, issueId, intensity,
                PERSUASION_CONSTANTS.BASE_PERSUASION_SPEECH,
                saturation, isLocalCounty
            );
            
            // Apply margin shift
            this.applyMarginShift(county, delta);
            
            // Turnout boost (larger in local county)
            var turnoutBoost = isLocalCounty ? 
                PERSUASION_CONSTANTS.SPEECH_TURNOUT_BOOST * 2 : 
                PERSUASION_CONSTANTS.SPEECH_TURNOUT_BOOST;
            this.applyTurnoutBoost(county, turnoutBoost);
        }
        
        // Update interest group turnout propensity for aligned groups
        if (typeof updateGroupTurnoutFromIssue !== 'undefined') {
            updateGroupTurnoutFromIssue(issueId, gameData.selectedParty, intensity);
        }
        this.applyIssueGroupMomentum(issueId, intensity, 0.28);
        this.recordAppliedActionMetric(action, {
            issueId: issueId,
            turnoutKey: issueId,
            turnoutDelta: PERSUASION_CONSTANTS.SPEECH_TURNOUT_BOOST * intensity
        });
    },
    applyRallyAction: function(action) {
        var stateCode = action.state;
        Favorability.change(gameData.candidate.id,0.5,{stateCode:stateCode,recognition:0.3});
        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips || !Counties || !Counties.countyData) return;

        if (typeof recordPlayerPressure === 'function') {
            recordPlayerPressure(stateCode, 'RALLY', 1);
        }
        
        var rallyDelta = PERSUASION_CONSTANTS.BASE_PERSUASION_RALLY;

        // v2: Charisma scaling for rallies
        if (gameData.candidate && gameData.candidate.charisma) {
            rallyDelta *= gameData.candidate.charisma;
        }

        // v2: Momentum multiplier
        if (typeof MOMENTUM_CONSTANTS !== 'undefined') {
            rallyDelta *= (1.0 + MOMENTUM_CONSTANTS.EFFECT_SCALE * (gameData.campaignMomentum || 0));
        }

        var stateCounties = this.getStateCounties(stateCode);
        for (var ci = 0; ci < stateCounties.length; ci++) {
            var county = stateCounties[ci];
            this.applyTurnoutBoost(county, PERSUASION_CONSTANTS.RALLY_TURNOUT_BOOST);
            this.applyMarginShift(county, rallyDelta);
        }
        this.applyRallyGroupMomentum(stateCode);
        this.recordAppliedActionMetric(action, {
            turnoutKey: 'rally',
            turnoutDelta: PERSUASION_CONSTANTS.RALLY_TURNOUT_BOOST
        });
    },

    // Apply a FIELD action (targeted turnout boost by demographic group)
    applyFieldAction: function(action) {
        var stateCode = action.state;
        var groupId = action.groupId;
        var intensity = action.intensity || 1;

        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips || !Counties || !Counties.countyData) return;

        var stateCounties = this.getStateCounties(stateCode);
        for (var ci = 0; ci < stateCounties.length; ci++) {
            var county = stateCounties[ci];
            var groupShare = Counties.getCountyGroupShare ? Counties.getCountyGroupShare(county, groupId) : 0;
            if (groupShare <= 0) continue;
            var turnoutBoost = PERSUASION_CONSTANTS.FIELD_TURNOUT_BOOST * intensity * groupShare * PERSUASION_CONSTANTS.CONTACT_RATE_EFFICIENCY;
            this.applyTurnoutBoost(county, turnoutBoost);
        }
        this.applyTargetGroupMomentum(groupId, intensity * 0.65 * PERSUASION_CONSTANTS.CONTACT_RATE_EFFICIENCY);
        this.boostGroupTurnout(groupId, BUFF_CONSTANTS.GROUP_TURNOUT_RATE * intensity * 2.5 * PERSUASION_CONSTANTS.CONTACT_RATE_EFFICIENCY);
        this.recordAppliedActionMetric(action, {
            groupId: groupId,
            turnoutKey: groupId,
            turnoutDelta: PERSUASION_CONSTANTS.FIELD_TURNOUT_BOOST * intensity * PERSUASION_CONSTANTS.CONTACT_RATE_EFFICIENCY
        });
    },

    // Apply a DIGITAL action (targeted persuasion + turnout)
    applyDigitalAction: function(action) {
        var stateCode = action.state;
        var groupId = action.groupId;
        var intensity = action.intensity || 1;

        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips || !Counties || !Counties.countyData) return;

        var stateCounties = this.getStateCounties(stateCode);
        for (var ci = 0; ci < stateCounties.length; ci++) {
            var county = stateCounties[ci];
            var groupShare = Counties.getCountyGroupShare ? Counties.getCountyGroupShare(county, groupId) : 0;
            if (groupShare <= 0) continue;

                var delta = PERSUASION_CONSTANTS.BASE_PERSUASION_DIGITAL * intensity * groupShare;

                // v2: Age-group targeting bonus for Digital
                if (INTEREST_GROUPS[groupId] && INTEREST_GROUPS[groupId].ageSkew === 'young') {
                    delta *= 1.25;
                } else if (INTEREST_GROUPS[groupId] && INTEREST_GROUPS[groupId].ageSkew === 'old') {
                    delta *= 0.80;
                }

                // v2: Momentum multiplier
                if (typeof MOMENTUM_CONSTANTS !== 'undefined') {
                    delta *= (1.0 + MOMENTUM_CONSTANTS.EFFECT_SCALE * (gameData.campaignMomentum || 0));
                }

                // v2: Endorsement digital bonus
                if (typeof Endorsements !== 'undefined' && Endorsements.getActiveEffectMultiplier) {
                    delta *= Endorsements.getActiveEffectMultiplier('digital');
                }

                this.applyMarginShift(county, delta);
                this.applyTurnoutBoost(county, PERSUASION_CONSTANTS.DIGITAL_TURNOUT_BOOST * intensity * groupShare);
        }
        this.applyTargetGroupMomentum(groupId, intensity * 0.45);
        this.boostGroupTurnout(groupId, BUFF_CONSTANTS.GROUP_TURNOUT_RATE * intensity * 1.5);
        this.recordAppliedActionMetric(action, {
            groupId: groupId,
            turnoutKey: groupId,
            turnoutDelta: PERSUASION_CONSTANTS.DIGITAL_TURNOUT_BOOST * intensity
        });
    },
    
    // v1 Spec Ticket 7: Zaller RAS Persuasion Pipeline
    applyPersuasionAttempt: function(factionCell, message) {
        var cell = factionCell || this.getOrCreateFactionCell('default');
        var intensity = (message && message.intensity !== undefined) ? message.intensity : 1;
        var awareness = (cell.awareness !== undefined) ? cell.awareness : 0.5;
        
        var pReceive = 1 - Math.exp(-RAS_CONFIG.RECEIVE_K * intensity * awareness);
        if (Math.random() > pReceive) return 0; // Not received
        
        var messagePos = (message && message.issuePosition !== undefined) ? message.issuePosition : 0.5;
        var cellPos = (cell.expressedPosition !== undefined) ? cell.expressedPosition : 0.5;
        var distance = Math.abs(messagePos - cellPos);
        var counterAttitudinalPenalty = (message && message.isCounterAttitudinal) ? distance : 0;
        
        var commitment = (cell.commitment !== undefined) ? cell.commitment : 0.5;
        var pAccept = Math.pow(1 - commitment, RAS_CONFIG.ACCEPT_GAMMA) * (1 - counterAttitudinalPenalty);
        
        if (Math.random() > clamp(pAccept, 0, 1)) return 0; // Received but resisted
        
        // Accepted: update expressed position toward the message
        var prev = cellPos;
        cell.expressedPosition = (1 - RAS_CONFIG.SAMPLE_LAMBDA) * prev + RAS_CONFIG.SAMPLE_LAMBDA * messagePos;
        return cell.expressedPosition - prev;
    },

    // v1 Spec Ticket 9: Affective Polarization
    updateNegPartisanship: function(factionCell, opposingFactionId, attackAdExposureThisTick) {
        if (!factionCell) return 0.2;
        if (!factionCell.negPartisanship) factionCell.negPartisanship = {};
        if (!factionCell.negPartisanshipBaseline) factionCell.negPartisanshipBaseline = {};

        var current = factionCell.negPartisanship[opposingFactionId] !== undefined ? factionCell.negPartisanship[opposingFactionId] : 0.2;
        var baseline = factionCell.negPartisanshipBaseline[opposingFactionId] !== undefined ? factionCell.negPartisanshipBaseline[opposingFactionId] : 0.2;

        var grown = current + AFFECTIVE_CONFIG.ETA_GROWTH * (attackAdExposureThisTick || 0);
        var decayed = grown - AFFECTIVE_CONFIG.DELTA_DECAY * (grown - baseline);

        factionCell.negPartisanship[opposingFactionId] = clamp(decayed, 0, 1);
        return factionCell.negPartisanship[opposingFactionId];
    },

    computeVoteUtility: function(factionCell, alignmentScore, opposingFactionId) {
        var negPart = (factionCell && factionCell.negPartisanship && factionCell.negPartisanship[opposingFactionId] !== undefined)
            ? factionCell.negPartisanship[opposingFactionId] : 0.2;
        return AFFECTIVE_CONFIG.W1_ALIGNMENT * alignmentScore - AFFECTIVE_CONFIG.W2_NEG_PARTISANSHIP * negPart;
    },

    // v1 Spec Ticket 12: Elaboration Likelihood Model
    computeAdEffect: function(factionCell, issueAlignmentEffect, peripheralCueEffect) {
        var A = (factionCell && factionCell.awareness !== undefined) ? factionCell.awareness : 0.5;
        var peri = (peripheralCueEffect !== undefined) ? peripheralCueEffect : 0.4;
        return A * issueAlignmentEffect + (1 - A) * peri;
    },

    getOrCreateFactionCell: function(groupId) {
        if (!gameData.factionCells) gameData.factionCells = {};
        if (!gameData.factionCells[groupId]) {
            var awareness = 0.5;
            var commitment = 0.5;
            var expressedPosition = 0.5;
            
            if (groupId === 'college' || groupId === 'whitecollar' || groupId === 'progressives' || groupId === 'activist_left') {
                awareness = 0.75;
            } else if (groupId === 'rural' || groupId === 'noncollege' || groupId === 'youth') {
                awareness = 0.40;
            }
            
            if (groupId === 'maga' || groupId === 'america_first_conservative' || groupId === 'activist_left' || groupId === 'evangelical') {
                commitment = 0.85;
                expressedPosition = (groupId.indexOf('left') !== -1 || groupId === 'progressives') ? 0.1 : 0.9;
            } else if (groupId === 'centrists' || groupId === 'unaligned_center' || groupId === 'suburban') {
                commitment = 0.25;
                expressedPosition = 0.5;
            }
            
            gameData.factionCells[groupId] = {
                id: groupId,
                factionId: groupId,
                awareness: awareness,
                commitment: commitment,
                expressedPosition: expressedPosition,
                negPartisanship: {},
                negPartisanshipBaseline: {}
            };
        }
        return gameData.factionCells[groupId];
    },

    // Calculate persuasion delta for a single county based on interest group composition
    calculateCountyPersuasion: function(county, issueId, intensity, baseStrength, saturation, isLocal) {
        var candidateId = gameData.candidate ? gameData.candidate.id : null;
        if (!candidateId) return 0;
        
        var totalDelta = 0;
        
        // Use county ig data directly (authoritative, populated for all counties)
        var countyIg = (county && county.ig) ? county.ig : null;
        
        // Iterate through all interest groups
        for (var groupId in INTEREST_GROUPS) {
            // Map INTEREST_GROUPS key → county ig key
            var igKey = (typeof _mapGroupToIgKey !== 'undefined') ? _mapGroupToIgKey(groupId) : groupId;
            
            var groupShare = 0;
            if (countyIg && igKey && countyIg[igKey] !== undefined) {
                groupShare = countyIg[igKey]; // Already a percentage (0-100)
            } else if (countyIg && igKey === null) {
                // Special fallbacks for unmapped groups
                if (groupId === 'rural') groupShare = (county.t === 'Rural') ? 85 : (county.t === 'Mixed' ? 35 : 5);
                else if (groupId === 'urban') groupShare = (county.t === 'Urban') ? 80 : (county.t === 'Mixed' ? 30 : 5);
                else if (groupId === 'suburban') groupShare = (county.t === 'Mixed') ? 60 : (county.t === 'Urban' ? 25 : 10);
                else if (groupId === 'noncollege' && countyIg.college !== undefined) groupShare = 100 - countyIg.college;
            } else if (!countyIg) {
                // Fallback: use state demographics
                var stateDemographics = this.getCountyDemographics(county);
                groupShare = stateDemographics[groupId] || 0;
            }
            
            if (groupShare <= 0) continue;
            
            // Get issue importance for this group
            var importance = this.getGroupIssueImportance(groupId, issueId);
            
            // Get alignment between candidate and group on this issue (-1 to +1)
            var alignment = this.calculateAlignment(candidateId, groupId, issueId);
            
            var factionCell = this.getOrCreateFactionCell(groupId);
            
            // Ticket 7: Zaller RAS message persuasion attempt
            var normPos = (alignment + 1) / 2; // scale [-1, 1] to [0, 1]
            var isCounter = (alignment < 0);
            this.applyPersuasionAttempt(factionCell, {
                issuePosition: normPos,
                intensity: intensity,
                isCounterAttitudinal: isCounter
            });
            
            // Ticket 9: Affective Polarization & Vote Utility
            var opposingParty = (gameData.selectedParty === 'D') ? 'R' : 'D';
            var opposingFaction = (opposingParty === 'R') ? 'america_first_conservative' : 'activist_left';
            var utility = this.computeVoteUtility(factionCell, alignment, opposingFaction);
            
            // Ticket 12: ELM ad effect blending
            var defaultPeripheralCue = (baseStrength === PERSUASION_CONSTANTS.BASE_PERSUASION_AD) ? 0.5 : 0.3;
            var effectiveEffect = this.computeAdEffect(factionCell, utility, defaultPeripheralCue);
            
            // v2: Persuadable Fraction (only a sliver of the group is actually movable)
            var persuadableShare = (groupShare / 100) * PERSUASION_CONSTANTS.PERSUADABLE_FRACTION;
            
            // Calculate delta for this group
            var groupDelta = persuadableShare * importance * effectiveEffect * baseStrength * intensity;
            
            // v2: Unpopular position trigger
            if (alignment <= -0.5 && (baseStrength === PERSUASION_CONSTANTS.BASE_PERSUASION_AD || baseStrength === PERSUASION_CONSTANTS.BASE_PERSUASION_DIGITAL)) {
                 groupDelta *= PERSUASION_CONSTANTS.UNPOPULAR_POSITION_TRIGGER;
            }
            
            totalDelta += groupDelta;
        }
        
        // --- ADDED METRIC MULTIPLIERS (Issue Saliency & Turnout Spikes) ---
        if (countyIg) {
            // 1. Tough on Crime (Crime Percentile)
            if (issueId === 'criminal') {
                var crimeMod = (countyIg.crime_pctile || 0.5) * 0.8 + 0.6; // 0.6x to 1.4x
                totalDelta *= crimeMod;
            }
            
            // 2. Economic Anxiety (Income + Job Growth)
            // Bottom 30% income + bottom 30% job growth = massive populist elastic bonus
            if (countyIg.income_pctile < 0.3 && countyIg.job_growth_pctile < 0.3) {
                var isIncumbent = (gameData.candidate && gameData.candidate.party === 'R'); // If R is incumbent
                var isPopulist = (gameData.candidate && (gameData.candidate.factionId === 'maga' || gameData.candidate.factionId === 'progressive'));
                if (isPopulist) {
                    totalDelta *= 1.35; // Bonus for populists in left-behind areas
                } else if (isIncumbent) {
                    totalDelta *= 0.80; // Penalty for incumbents
                }
            }
            
            // 3. Manufacturing / Tariffs
            if (issueId === 'trade') {
                var mfgMod = (countyIg.manufacturing_pctile || 0.5) * 1.0 + 0.5; // Up to 1.5x
                totalDelta *= mfgMod;
            }
            
            // 4. Healthcare / Uninsured
            if (issueId === 'healthcare') {
                var hlthMod = (countyIg.uninsured_pctile || 0.5) * 0.8 + 0.6;
                totalDelta *= hlthMod;
            }
        }
        // ------------------------------------------------------------------
        
        // Apply saturation
        totalDelta *= saturation;

        // v2: Momentum multiplier
        if (typeof MOMENTUM_CONSTANTS !== 'undefined') {
            totalDelta *= (1.0 + MOMENTUM_CONSTANTS.EFFECT_SCALE * (gameData.campaignMomentum || 0));
        }

        // v2: Issue fatigue
        if (typeof this.getIssueFatigueMultiplier === 'function') {
            var stateCode = this.getStateCodeFromFips(county.fips || county.s || 0);
            if (stateCode && issueId) {
                totalDelta *= this.getIssueFatigueMultiplier(stateCode, issueId);
            }
        }

        // Apply favorability multiplier. Neutral is 50%; strong favorability adds persuasion.
        if (typeof Campaign !== 'undefined' && Campaign.getFavorability) {
            totalDelta *= 0.75 + Campaign.getFavorability();
        }
        
        // Apply localized multiplier if this is a speech in this county
        if (isLocal) {
            totalDelta *= PERSUASION_CONSTANTS.SPEECH_LOCAL_MULTIPLIER;
        }
        
        return totalDelta;
    },
    
    // v2: Process weekly decay of persuasion effects back toward baseline
    processWeeklyDecay: function() {
        if (!Counties || !Counties.countyData) return;
        
        var decayRate = PERSUASION_CONSTANTS.PERSUASION_DECAY_WEEKLY || 0.6; // 40% decays, 60% remains
        
        for (var fips in Counties.countyData) {
            var county = Counties.countyData[fips];
            if (!county.v || !county.originalV) continue;
            
            var parties = ['D', 'R', 'G', 'L', 'I', 'PSL'];
            var total = 0;
            
            for (var i = 0; i < parties.length; i++) {
                var party = parties[i];
                var current = county.v[party] || 0;
                var original = county.originalV[party] || 0;
                
                // Diff is the delta we've created via persuasion actions
                var diff = current - original;
                
                // Decay the diff
                var newCurrent = original + (diff * decayRate);
                county.v[party] = Math.max(0, newCurrent);
                total += county.v[party];
            }
            
            // Re-normalize to 100% just in case
            if (total > 0 && total !== 100) {
                var scale = 100 / total;
                for (var j = 0; j < parties.length; j++) {
                    county.v[parties[j]] *= scale;
                }
            }
        }
    },
    
    // Get county demographics — uses county's own ig data directly (populated for all 3142 counties)
    getCountyDemographics: function(county) {
        // County ig data is the authoritative source; fall back to state-level if not present
        if (county && county.ig) {
            return county.ig;
        }
        // Fallback: use state-level demographics
        var stateCode = this.getStateCodeFromFips(county ? county.fips : null);
        if (stateCode && STATE_DEMOGRAPHICS[stateCode]) {
            return STATE_DEMOGRAPHICS[stateCode];
        }
        return DEFAULT_DEMOGRAPHICS;
    },
    
    // Extract state code from FIPS
    getStateCodeFromFips: function(fips) {
        var paddedFips = String(fips).padStart(5, '0');
        var stateFips = paddedFips.substring(0, 2);
        
        for (var code in STATES) {
            if (STATES[code].fips === stateFips) {
                return code;
            }
        }
        return null;
    },
    
    // Apply margin shift to county
    applyMarginShift: function(county, delta) {
        if (!county.v) return;
        
        // Delta is D-R margin shift
        // Positive delta = help D, hurt R
        // Negative delta = help R, hurt D
        
        var playerParty = gameData.selectedParty;
        
        if (playerParty === 'D') {
            county.v.D = Math.min(100, Math.max(0, county.v.D + delta));
            county.v.R = Math.min(100, Math.max(0, county.v.R - delta));
        } else if (playerParty === 'R') {
            county.v.R = Math.min(100, Math.max(0, county.v.R + delta));
            county.v.D = Math.min(100, Math.max(0, county.v.D - delta));
        }
        // Third parties: apply smaller effect
        else {
            var thirdDelta = delta * 0.55;
            if (county.v[playerParty] !== undefined) {
                county.v[playerParty] = Math.min(35, Math.max(0, county.v[playerParty] + thirdDelta));
                county.v.D = Math.max(1, (county.v.D || 0) - thirdDelta * 0.45);
                county.v.R = Math.max(1, (county.v.R || 0) - thirdDelta * 0.45);
            }
        }
    },
    
    // Apply turnout boost to county
    applyTurnoutBoost: function(county, boostAmount) {
        if (!county.turnout) {
            county.turnout = { player: 1.0, demOpponent: 1.0, repOpponent: 1.0, thirdParty: 0.7 };
        }

        // v2: Turnout cap enforcement
        if (typeof PERSUASION_CONSTANTS.TURNOUT_BOOST_CAP !== 'undefined') {
            var currentBoost = (county.turnout.player || 1.0) - 1.0;
            var remainingCap = PERSUASION_CONSTANTS.TURNOUT_BOOST_CAP - currentBoost;
            if (remainingCap <= 0) return;
            boostAmount = Math.min(boostAmount, remainingCap);
        }
        
        var playerParty = gameData.selectedParty;
        
        if (playerParty === 'D' || playerParty === 'R') {
            county.turnout.player = Math.min(1.3, (county.turnout.player || 1.0) + boostAmount);
        } else {
            county.turnout.thirdParty = Math.min(1.3, (county.turnout.thirdParty || 0.7) + (boostAmount * 0.5));
        }
    },

    recordAppliedActionMetric: function(action, details) {
        if (!action || !action.state || !gameData.states[action.state]) return;
        var state = gameData.states[action.state];
        if (!state.actionMetrics) {
            state.actionMetrics = { AD: 0, SPEECH: 0, RALLY: 0, FIELD: 0, DIGITAL: 0 };
        }
        state.actionMetrics[action.type] = (state.actionMetrics[action.type] || 0) + 1;
        if (!state.turnoutBoosts) state.turnoutBoosts = {};
        var turnoutKey = (details && details.turnoutKey) || action.groupId || action.issueId || action.type.toLowerCase();
        var turnoutDelta = (details && details.turnoutDelta) || 0;
        if (turnoutKey && turnoutDelta) {
            state.turnoutBoosts[turnoutKey] = (state.turnoutBoosts[turnoutKey] || 0) + turnoutDelta;
        }
        if (details && details.spend) {
            state.adSpent = (state.adSpent || 0) + details.spend;
        }
    },

    applyIssueGroupMomentum: function(issueId, intensity, scale) {
        if (typeof applyCampaignGroupSwing !== 'function' || !gameData.candidate) return;
        if (typeof INTEREST_GROUPS === 'undefined') return;
        for (var groupId in INTEREST_GROUPS) {
            var importance = this.getGroupIssueImportance(groupId, issueId);
            if (importance <= 0.2) continue;
            var alignment = this.calculateAlignment(gameData.candidate.id, groupId, issueId);
            var delta = (alignment - 0.45) * importance * (intensity || 1) * (scale || 0.2);
            applyCampaignGroupSwing(groupId, delta);
        }
    },

    applyTargetGroupMomentum: function(groupId, delta) {
        if (typeof applyCampaignGroupSwing !== 'function' || !groupId) return;
        applyCampaignGroupSwing(groupId, delta);
    },

    boostGroupTurnout: function(groupId, delta) {
        if (!groupId || !isFinite(delta)) return;
        if (!gameData.issueTurnout && typeof initInterestGroupTurnout === 'function') {
            initInterestGroupTurnout();
        }
        if (!gameData.issueTurnout) return;
        gameData.issueTurnout[groupId] = Math.max(BUFF_CONSTANTS.MIN_GROUP_TURNOUT,
            Math.min(BUFF_CONSTANTS.MAX_GROUP_TURNOUT, (gameData.issueTurnout[groupId] || 1.0) + delta));
        if (typeof recomputeCoalitionTurnout === 'function') {
            recomputeCoalitionTurnout();
        }
    },

    applyRallyGroupMomentum: function(stateCode) {
        if (typeof applyCampaignGroupSwing !== 'function') return;
        var topGroups = this.getStateTopTargetGroups(stateCode, 3);
        for (var i = 0; i < topGroups.length; i++) {
            applyCampaignGroupSwing(topGroups[i].id, 0.22 * (1 - (i * 0.18)));
        }
    },

    getStateTopTargetGroups: function(stateCode, limit) {
        var groups = (typeof TARGETABLE_GROUPS !== 'undefined') ? TARGETABLE_GROUPS : [];
        var scored = [];
        for (var i = 0; i < groups.length; i++) {
            var groupId = groups[i];
            var share = this.getStateGroupShare(stateCode, groupId);
            if (share > 0) scored.push({ id: groupId, share: share });
        }
        scored.sort(function(a, b) { return b.share - a.share; });
        return scored.slice(0, limit || 3);
    },

    getStateGroupShare: function(stateCode, groupId) {
        if (!STATES[stateCode] || !Counties || !Counties.countyData || !Counties.getCountyGroupShare) return 0;
        var stateCounties = this.getStateCounties(stateCode);
        var weightedShare = 0;
        var totalPop = 0;
        for (var ci = 0; ci < stateCounties.length; ci++) {
            var county = stateCounties[ci];
            var pop = county.p || 0;
            weightedShare += pop * Counties.getCountyGroupShare(county, groupId);
            totalPop += pop;
        }
        return totalPop > 0 ? weightedShare / totalPop : 0;
    },
    
    // Get display info for pending actions
    getPendingActionsSummary: function() {
        if (!gameData.pendingActions || gameData.pendingActions.length === 0) {
            return "No actions queued";
        }
        
        var ads = 0, speeches = 0, rallies = 0, fields = 0, digitals = 0;
        var surrogates = 0, debatePreps = 0, oppoResearch = 0;
        
        for (var i = 0; i < gameData.pendingActions.length; i++) {
            var action = gameData.pendingActions[i];
            if (action.type === 'AD') ads++;
            else if (action.type === 'SPEECH') speeches++;
            else if (action.type === 'RALLY') rallies++;
            else if (action.type === 'FIELD') fields++;
            else if (action.type === 'DIGITAL') digitals++;
            else if (action.type === 'SURROGATE') surrogates++;
            else if (action.type === 'DEBATE_PREP') debatePreps++;
            else if (action.type === 'OPPO_RESEARCH') oppoResearch++;
        }
        
        var parts = [];
        if (ads > 0) parts.push(ads + ' ad' + (ads > 1 ? 's' : ''));
        if (speeches > 0) parts.push(speeches + ' speech' + (speeches > 1 ? 'es' : ''));
        if (rallies > 0) parts.push(rallies + ' rall' + (rallies > 1 ? 'ies' : 'y'));
        if (fields > 0) parts.push(fields + ' field op' + (fields > 1 ? 's' : ''));
        if (digitals > 0) parts.push(digitals + ' digital');
        if (surrogates > 0) parts.push(surrogates + ' surrogate' + (surrogates > 1 ? 's' : ''));
        if (debatePreps > 0) parts.push(debatePreps + ' debate prep');
        if (oppoResearch > 0) parts.push(oppoResearch + ' oppo research');
        
        return parts.join(', ') + ' queued';
    },

    // v2: SURROGATE action — 60% of AD effect, no turn pressure, only in unvisited states
    applySurrogateAction: function(action) {
        var stateCode = action.state;
        Favorability.change(gameData.candidate.id,0.35,{stateCode:stateCode,recognition:0.2});
        var issueId = action.issueId;
        var intensity = action.intensity || 1;

        // Check if state was physically visited this turn
        if (gameData.visitedStatesThisTurn && gameData.visitedStatesThisTurn.indexOf(stateCode) !== -1) {
            Utils.showToast('Cannot send surrogate to a state you visited this turn');
            return;
        }

        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips || !Counties || !Counties.countyData) return;

        // Track issue fatigue
        if (issueId) this.trackIssueFatigue(stateCode, issueId);

        var surrogateScale = PERSUASION_CONSTANTS.SURROGATE_SCALE || 0.6;
        var stateCounties = this.getStateCounties(stateCode);
        for (var ci = 0; ci < stateCounties.length; ci++) {
            var county = stateCounties[ci];
            var delta = this.calculateCountyPersuasion(
                county, issueId, intensity,
                PERSUASION_CONSTANTS.BASE_PERSUASION_AD * surrogateScale,
                1.0, false // No saturation penalty, no localized
            );
            this.applyMarginShift(county, delta);
            this.applyTurnoutBoost(county, (PERSUASION_CONSTANTS.SURROGATE_TURNOUT_BOOST || 0.003) * intensity);
        }

        if (typeof updateGroupTurnoutFromIssue !== 'undefined' && issueId) {
            updateGroupTurnoutFromIssue(issueId, gameData.selectedParty, intensity * 0.5);
        }
        this.applyIssueGroupMomentum(issueId, intensity, 0.10);
        Utils.addLog('📢 Surrogate dispatched to ' + gameData.states[stateCode].name + ' on ' + (issueId || 'general'));
    },

    // v2: DEBATE PREP action — sets buff flag
    applyDebatePrepAction: function(action) {
        gameData.debatePrepBuff = true;
        Utils.addLog('📚 Debate preparation completed — ready for next debate!');
        Utils.showToast('📚 Debate prep complete — +15% debate performance');
    },

    // v2: OPPO RESEARCH action — delegates to Scandals module
    applyOppoResearchAction: function(action) {
        var targetParty = action.targetParty;
        if (!targetParty) {
            // Default to major opponent
            targetParty = gameData.selectedParty === 'D' ? 'R' : 'D';
        }
        if (typeof Scandals !== 'undefined' && Scandals.rollOppoResearch) {
            Scandals.rollOppoResearch(targetParty);
        } else {
            Utils.addLog('🔍 Opposition research conducted');
        }
    }
};

// Global function exports for theoretical modules
function applyPersuasionAttempt(factionCell, message) {
    return Persuasion.applyPersuasionAttempt(factionCell, message);
}
function updateNegPartisanship(factionCell, opposingFactionId, attackAdExposureThisTick) {
    return Persuasion.updateNegPartisanship(factionCell, opposingFactionId, attackAdExposureThisTick);
}
function computeVoteUtility(factionCell, alignmentScore, opposingFactionId) {
    return Persuasion.computeVoteUtility(factionCell, alignmentScore, opposingFactionId);
}
function computeAdEffect(factionCell, issueAlignmentEffect, peripheralCueEffect) {
    return Persuasion.computeAdEffect(factionCell, issueAlignmentEffect, peripheralCueEffect);
}
