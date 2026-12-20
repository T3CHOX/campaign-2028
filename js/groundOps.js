/* ============================================
   DECISION 2028 - GROUND OPERATIONS SYSTEM
   ============================================ */

var GroundOps = {
    // Core state
    initGroundOps: function() {
        gameData.groundOps = {
            offices: {},        // { stateCode: { count, quality, weekOpened } }
            staffLevels: {},    // { stateCode: number (0-60) }
            volunteerPools: {}, // { stateCode: number (0-500) }
            voterFiles: {},     // { stateCode: { quality: 0-1.0, coverage: 0-1.0 } }
            contactHistory: {}, // { stateCode: { cumulativeContacts: 0 } }
            gotv: {}            // { stateCode: { activated: bool, weekActivated: int } }
        };
        
        // Initialize for all states
        for (var code in STATES) {
            gameData.groundOps.offices[code] = { count: 0, quality: 0, weekOpened: [] };
            gameData.groundOps.staffLevels[code] = 0;
            gameData.groundOps.volunteerPools[code] = 0;
            gameData.groundOps.voterFiles[code] = { quality: 0.2, coverage: 0.1 }; // Base minimal files
            gameData.groundOps.contactHistory[code] = { cumulativeContacts: 0 };
            gameData.groundOps.gotv[code] = { activated: false, weekActivated: 0 };
        }
    },

    // 2A. OPEN OFFICE
    officeWeek: function() {
        return Math.floor(new Date(gameData.currentDate).getTime() / 604800000);
    },

    tiers: [
        {name:'Rural Outpost', cost:1, rent:1, output:1},
        {name:'Standard', cost:1.8, rent:1.75, output:1.65},
        {name:'Metro Hub', cost:2.8, rent:2.65, output:2.35}
    ],

    officeTerms: function(county, tier) {
        var voters = county.regVoters || county.p * 0.7 || 20000;
        var countyType = Utils.getDisplayTier(county.t);
        var market = countyType === 'Highly Urban' ? 1.8 : countyType === 'Urban/Dense Suburban' ? 1.55 : countyType === 'Suburban/Mixed' ? 1.35 : 1;
        var income = county.context && county.context.medianIncome;
        if (income > 0) market *= Math.max(0.75, Math.min(1.8, income / 70000));
        var month = new Date(gameData.currentDate).getMonth();
        var late = new Date(gameData.currentDate).getFullYear() === 2028 && (month === 9 || month === 10);
        var plan = this.tiers[(tier || 1) - 1];
        return {staffMultiplier: market * (late ? 1.3 : 1), capacity: Math.min(6, Math.max(1, Math.ceil(voters / 160000))),
            cost: market * (late ? 0.78 : 0.60) * plan.cost, rent: market * (late ? 0.0675 : 0.045) * plan.rent,
            efficiency: late ? 0.75 : month >= 2 && month <= 7 ? 1.15 : 1};
    },

    directives: function(county) {
        var ops = gameData.groundOps;
        var saved = ops.directives && ops.directives[county.fips] || {};
        var date = gameData.electionDay;
        if (typeof PrimaryNative !== 'undefined' && PrimaryNative.active()) {
            var race = PrimaryCampaign.getContests(gameData.selectedParty).find(function(c) {
                return c.state === county.s && c.status === 'scheduled' && c.delegates > 0;
            });
            date = race && new Date(race.date + 'T12:00:00');
        }
        var days = date ? Math.round((new Date(date) - new Date(gameData.currentDate)) / 86400000) : Infinity;
        var late = days >= 0 && days <= 42;
        var registration = typeof MichiganModel !== 'undefined' && MichiganModel.isRegistrationOpen(county.s);
        var focus = saved.focus || 'balanced';
        if ((focus === 'registration' && !registration) || (focus === 'gotv' && !late)) focus = 'balanced';
        return {focus:focus, surge:late && !!saved.surge, late:late, registration:registration};
    },

    setDirectives: function(county, changes) {
        var ops = gameData.groundOps;
        var settings = Object.assign(this.directives(county), changes);
        (ops.directives || (ops.directives = {}))[county.fips] = {focus:settings.focus, surge:settings.surge};
        this.refreshCoverage();
    },

    upgradeOffice: function(node) {
        var county = Counties.countyData[node.fips], tier = node.tier || 1;
        if (tier >= this.tiers.length || node.closed != null || node.owner) return false;
        var next = this.officeTerms(county, tier + 1);
        var cost = next.cost - this.officeTerms(county, tier).cost;
        if (gameData.funds < cost) return false;
        gameData.funds -= cost;
        node.tier = tier + 1;
        node.rent = next.rent;
        node.upgraded = this.officeWeek();
        this.refreshCoverage();
        return true;
    },

    localOffices: function(fips, owner) {
        return (gameData.groundOps.nodes || []).filter(function(n) { return n.fips === fips && n.closed == null && (n.owner || null) === (owner || null); });
    },

    officeReach: function(county) {
        var origin = Counties.getCountyCentroid(county.fips), reach = {};
        var padded = String(county.fips).padStart(5, '0');
        if (!Counties.hasRallyDistanceRatios()) Counties.initializeRallyDistanceRatios();
        var scale = Counties.getMilesPerPixelRatio(padded.slice(0, 2));
        if (!origin || !scale) return reach;
        (COUNTY_BORDERS[padded] || []).forEach(function(id) {
            var key = Counties.normalizeFips(id), other = Counties.countyData[key];
            var point = other && Counties.getCountyCentroid(key);
            if (!point || other.s !== county.s) return;
            var miles = Counties.getPixelDistance(origin, point) * scale;
            if (miles <= 45) reach[key] = 0.5 - 0.25 * miles / 45;
        });
        return reach;
    },

    openFieldOffice: function(stateCode, countyFips, rival, tier) {
        var county = Counties.countyData[Counties.normalizeFips(countyFips)], ops = gameData.groundOps;
        if (!county || !ops || county.s !== stateCode) return false;
        tier = tier || 1;
        if (!this.tiers[tier - 1]) return false;
        var terms = this.officeTerms(county, tier);
        if (this.localOffices(county.fips, rival && rival.id).length >= terms.capacity || (rival ? rival.funds : gameData.funds) < terms.cost || (!rival && gameData.energy < 1)) return false;
        var votes = county.originalV || county.v || {};
        var support = Math.min(1, Math.max(0, (votes[rival ? rival.party : gameData.selectedParty] || 0) / 100));
        var organizingBase = Math.min(1, Math.max(0, (support - 0.20) / 0.55));
        var node = {tier:tier, owner:rival && rival.id, party:rival && rival.party, fips:county.fips, state:stateCode, opened:this.officeWeek(), rent:terms.rent,
            efficiency:terms.efficiency, volunteerRate:1 + 2 * organizingBase, neighbors:this.officeReach(county)};
        (ops.nodes || (ops.nodes = [])).push(node);
        if (rival) rival.funds -= terms.cost;
        else {
            gameData.funds -= terms.cost;
            gameData.energy--;
            ops.offices[stateCode].count++;
            Utils.addLog('Opened a field office in ' + county.n + ' for $' + terms.cost.toFixed(2) + 'M.');
        }
        this.refreshCoverage();
        return true;
    },

    closeFieldOffice: function(node) {
        if (!node || node.closed != null) return false;
        node.closed = this.officeWeek();
        gameData.groundOps.offices[node.state].count--;
        Utils.addLog('Closed a field office in ' + Counties.countyData[node.fips].n + '.');
        this.refreshCoverage();
        return true;
    },

    rallyMultiplier: function(nodes) {
        var week = this.officeWeek();
        var strength = nodes.reduce(function(sum, node) { return sum + GroundOps.maturity(node, week); }, 0);
        return 1 + Math.min(0.35, 0.18 * strength);
    },

    recordOfficeRally: function(nodes) {
        if (!nodes.length) return;
        var week = this.officeWeek();
        nodes.forEach(function(node) {
            var recruits = 2.5 * node.volunteerRate * node.efficiency * GroundOps.maturity(node, week);
            if (!(node.rallyUntil > week) && !node.owner) {
                var pools = gameData.groundOps.volunteerPools;
                pools[node.state] = Math.min(500, pools[node.state] + recruits);
            }
            node.rallyUntil = week + 2;
        });
        this.refreshCoverage();
    },

    maturity: function(node, week) {
        var age = Math.max(0, (node.closed == null ? week : node.closed) - node.opened);
        var residual = node.closed == null ? 1 : Math.max(0, 0.5 - 0.25 * (week - node.closed));
        var expansion = node.upgraded === (node.closed == null ? week : node.closed) ? 0.85 : 1;
        return [0.1, 0.4, 0.65, 1][Math.min(3, age)] * residual * expansion;
    },

    refreshCoverage: function() {
        var ops = gameData.groundOps, week = this.officeWeek(), coverage = {};
        ops.rivalCoverage = {};
        ops.rivalParties = {};
        ops.nodeCounts = {};
        (ops.nodes || []).forEach(function(node) {
            var key = (node.owner || gameData.candidate.id) + '|' + node.state;
            if (node.closed == null) ops.nodeCounts[key] = (ops.nodeCounts[key] || 0) + 1;
            var county = Counties.countyData[node.fips];
            if (!county) return;
            var directive = node.owner ? {focus:'balanced'} : GroundOps.directives(county);
            var tier = GroundOps.tiers[(node.tier || 1) - 1];
            var output = GroundOps.maturity(node, week) * tier.output * node.efficiency * (0.5 + node.volunteerRate / 4);
            if (node.owner) ops.rivalParties[node.owner] = node.party;
            var area = node.owner ? (ops.rivalCoverage[node.owner] || (ops.rivalCoverage[node.owner] = {})) : coverage;
            function apply(key, weight) {
                var target = Counties.countyData[key];
                if (!target) return;
                var row = area[key] || (area[key] = {reach:0, local:0, spillover:0, persuasion:0, turnout:0, registration:0, cure:0});
                var local = output * weight / GroundOps.officeTerms(target).capacity;
                row.reach = Math.min(1, row.reach + local);
                row[key === node.fips ? 'local' : 'spillover'] += local;
                row.persuasion += local * (node.rallyUntil > week ? 2 : 1) * (directive.focus === 'persuasion' ? 1.8 : directive.focus === 'balanced' ? 1 : 0.55);
                row.turnout += local * (directive.focus === 'gotv' ? 1.65 : directive.focus === 'balanced' ? 1 : 0.55) +
                    (directive.surge && node.closed == null ? 0.08 * weight : 0);
                row.registration += local * (directive.focus === 'registration' ? 2.5 : 1);
                if (directive.focus === 'gotv') row.cure += local;
            }
            apply(node.fips, 1);
            var spare = Math.max(0, 1 - (county.regVoters || 20000) / 80000);
            Object.keys(node.neighbors).forEach(function(key) { apply(key, Math.min(0.5, node.neighbors[key] * (1 + spare))); });
        });
        ops.coverage = coverage;
        if (typeof Electorate !== 'undefined') Electorate.invalidate();
    },

    processOfficeWeek: function() {
        var ops = gameData.groundOps, week = this.officeWeek();
        if (!ops.nodes || ops.lastOfficeWeek === week) return;
        ops.lastOfficeWeek = week;
        ops.nodes = ops.nodes.filter(function(node) { return node.closed == null || week - node.closed < 2; });
        ops.nodes.forEach(function(node) {
            if (node.closed != null) return;
            var primary = gameData.primary && gameData.primary.phase === 'primary';
            var ticket = node.owner && !primary && OpponentAI.getTicket(node.party);
            var rival = node.owner && (primary ? PrimaryCampaign.actor(node.owner) : ticket && ticket.pres);
            if (node.owner && (!rival || rival.id !== node.owner)) { node.closed = week; return; }
            var budget = rival || gameData;
            var county = Counties.countyData[node.fips];
            var surge = !rival && GroundOps.directives(county).surge;
            var upkeep = node.rent * (surge ? 1.65 : 1);
            if (budget.funds < upkeep) {
                node.closed = week;
                if (!rival) ops.offices[node.state].count--;
                else if (primary) PrimaryCampaign.org(rival, node.state).offices = Math.max(0, PrimaryCampaign.org(rival, node.state).offices - 1);
                Utils.addLog('Office closed in ' + Counties.countyData[node.fips].n + ' because rent exceeded campaign funds.');
                return;
            }
            budget.funds -= upkeep;
            var shifts = GroundOps.maturity(node, week) * node.volunteerRate * node.efficiency * (node.rallyUntil > week ? 1.5 : 1);
            if (rival) {
                if (primary) PrimaryCampaign.org(rival, node.state).volunteers += 5 * shifts;
                return;
            }
            ops.volunteerPools[node.state] = Math.min(500, ops.volunteerPools[node.state] + 5 * shifts);
            ops.contactHistory[node.state].cumulativeContacts += Math.round(250 * shifts * GroundOps.tiers[(node.tier || 1) - 1].output) + (surge ? 1800 : 0);
        });
        this.refreshCoverage();
        var bank = ops.bankedTurnout || (ops.bankedTurnout = {});
        Object.keys(ops.coverage).forEach(function(key) {
            bank[key] = Math.min(0.045, (bank[key] || 0) + Math.min(1.65, ops.coverage[key].turnout) * 0.006);
        });
    },

    // 2B. HIRE STAFF
    hireFieldStaff: function(stateCode, intensity) {
        var county = Counties.countyData[gameData.selectedCounty];
        var terms = county && this.officeTerms(county);
        var cost = 0.9 * intensity * (terms ? terms.staffMultiplier : 1);
        
        if (gameData.funds < cost) return false;
        gameData.funds -= cost;
        
        var addedStaff = 0;
        if (intensity === 1) addedStaff = 10;
        else if (intensity === 2) addedStaff = 18;
        else if (intensity >= 3) addedStaff = 24;
        
        var currentStaff = gameData.groundOps.staffLevels[stateCode] || 0;
        gameData.groundOps.staffLevels[stateCode] = Math.min(60, currentStaff + addedStaff);
        
        Utils.addLog("Hired Field Staff in " + STATES[stateCode].name + " (Level " + intensity + "). (-$" + cost + "M)");
        return true;
    },

    getStaffMultiplier: function(stateCode) {
        var staffLevel = gameData.groundOps.staffLevels[stateCode] || 0;
        return 0.75 + ((staffLevel / 60) * 0.50);
    },

    // 2C. CANVASS
    deployCanvassers: function(stateCode, intensity) {
        var cost = 0.6 * intensity;
        var energyCost = 1;
        
        if (gameData.funds < cost) return false;
        if (gameData.energy < energyCost) return false;
        
        var offices = gameData.groundOps.offices[stateCode].count;
        var staffLevel = gameData.groundOps.staffLevels[stateCode];
        
        if (offices < 1) {
            Utils.showToast("Requires at least 1 Field Office in the state.");
            return false;
        }
        if (staffLevel < 10) {
            Utils.showToast("Requires at least 10 Field Staff in the state.");
            return false;
        }
        
        gameData.funds -= cost;
        gameData.energy -= energyCost;
        
        var staffMult = this.getStaffMultiplier(stateCode);
        var volPool = gameData.groundOps.volunteerPools[stateCode] || 0;
        var voterFileMult = 0.75 + (gameData.groundOps.voterFiles[stateCode].quality * 0.50);
        
        var contacts = (intensity * 15000) * staffMult * voterFileMult * Math.pow(Math.max(1, volPool) / 100, 0.4);
        contacts = Math.min(80000, contacts);
        
        // Log contacts
        gameData.groundOps.contactHistory[stateCode].cumulativeContacts += contacts;
        
        // Voter File Update
        var statePop = STATES[stateCode].population || 5000000; 
        var registeredVoters = statePop * 0.7; // Estimate
        var coverageDelta = (contacts / registeredVoters) * 0.6;
        gameData.groundOps.voterFiles[stateCode].coverage = Math.min(1.0, gameData.groundOps.voterFiles[stateCode].coverage + coverageDelta);
        
        var county = Counties.countyData[gameData.selectedCounty];
        if (county && typeof Electorate !== 'undefined') {
            var issue = (gameData.candidate.priorities || [])[0] || 'economy';
            Electorate.expose({ countyId:county.fips, stateCode:stateCode, sponsorId:gameData.candidate.id,
                issueId:issue, type:'issue', exposure:Math.min(0.6, contacts / Math.max(1, county.regVoters || county.p)) });
        }

        Utils.addLog("Deployed Canvassers in " + STATES[stateCode].name + ". Made ~" + Math.round(contacts).toLocaleString() + " contacts. (-$" + cost + "M, -1 Energy)");
        return true;
    },

    // 2D. INVEST VOTER FILE
    investVoterFile: function(stateCode) {
        var cost = 1.2;
        if (gameData.funds < cost) return false;
        
        // Check cap
        var currentQuality = gameData.groundOps.voterFiles[stateCode].quality;
        if (currentQuality >= 1.0) {
            Utils.showToast("Voter file is already fully optimized.");
            return false;
        }
        
        gameData.funds -= cost;
        gameData.groundOps.voterFiles[stateCode].quality = Math.min(1.0, currentQuality + 0.20);
        gameData.groundOps.voterFiles[stateCode].coverage = Math.min(1.0, gameData.groundOps.voterFiles[stateCode].coverage + 0.10);
        
        Utils.addLog("Invested in Voter File data for " + STATES[stateCode].name + ". (-$1.2M)");
        return true;
    },

    // 2E. ACTIVATE GOTV
    activateGOTV: function(stateCode) {
        var baseCost = 2.5;
        var energyCost = 2;
        
        if (gameData.currentWeek < 14) {
            Utils.showToast("GOTV can only be activated in the final 4 weeks (Weeks 14-17).");
            return false;
        }
        
        if (gameData.groundOps.gotv[stateCode].activated) {
            Utils.showToast("GOTV already activated in this state.");
            return false;
        }
        
        // Volunteer cost reduction
        var volPool = gameData.groundOps.volunteerPools[stateCode] || 0;
        var costReduction = Math.min(0.5, (volPool / 500) * 0.5);
        var finalCost = baseCost - costReduction;
        
        if (gameData.funds < finalCost) return false;
        if (gameData.energy < energyCost) return false;
        
        gameData.funds -= finalCost;
        gameData.energy -= energyCost;
        
        gameData.groundOps.gotv[stateCode].activated = true;
        gameData.groundOps.gotv[stateCode].weekActivated = gameData.currentWeek;
        
        Utils.addLog("Activated GOTV Push in " + STATES[stateCode].name + "! (-$" + finalCost.toFixed(1) + "M, -2 Energy)");
        return true;
    },

    // Calculate GOTV lift (called during election / turnout calculation)
    getGOTVLift: function(stateCode) {
        if (!gameData.groundOps || !gameData.groundOps.gotv[stateCode] || !gameData.groundOps.gotv[stateCode].activated) return 0;
        
        var gotvBase = 0.045; // 4.5%
        
        var offices = gameData.groundOps.offices[stateCode].count;
        var staffLevel = gameData.groundOps.staffLevels[stateCode];
        var volPool = gameData.groundOps.volunteerPools[stateCode];
        var coverage = gameData.groundOps.voterFiles[stateCode].coverage;
        var cumContacts = gameData.groundOps.contactHistory[stateCode].cumulativeContacts;
        
        var infraMult = 0.5 + (Math.min(4, offices) / 4 * 0.25) + (staffLevel / 60 * 0.25) + (volPool / 500 * 0.25);
        var vfMult = 0.60 + (coverage * 0.80);
        var contactBonus = 1.0 + Math.min(0.40, (cumContacts / 200000) * 0.40);
        
        var turnoutLift = gotvBase * infraMult * vfMult * contactBonus;
        
        return Math.min(0.12, turnoutLift); // Cap at 12%
    },

    // Calculate Passive Turnout Bonus from Offices
    getPassiveOfficeBonus: function(stateCode, county) {
        if (!gameData.groundOps) return 0;
        var ops = gameData.groundOps;
        var local = county && ops.bankedTurnout && ops.bankedTurnout[county.fips] || 0;
        var offices = (ops.offices[stateCode].weekOpened || []).length;
        if (!offices) return local;
        
        var baseBonus = 0;
        if (offices === 1) baseBonus = 0.008;
        else if (offices === 2) baseBonus = 0.014;
        else if (offices === 3) baseBonus = 0.018;
        else baseBonus = 0.021;
        
        // Late game multiplier for early offices
        if (gameData.currentWeek >= 13) {
            var earlyOffices = 0;
            for (var i = 0; i < gameData.groundOps.offices[stateCode].weekOpened.length; i++) {
                if (gameData.groundOps.offices[stateCode].weekOpened[i] <= 5) {
                    earlyOffices++;
                }
            }
            if (earlyOffices > 0) {
                baseBonus *= 1.35;
            }
        }
        
        return baseBonus + local;
    },

    // WEEKLY PROCESSING
    processWeekly: function() {
        if (!gameData.groundOps) return;
        
        this.processOfficeWeek();
        var momentum = gameData.campaignMomentum || 0; // -1.0 to 1.0
        
        for (var code in STATES) {
            // 1. Staff Decay (5% natural, 10% if broke)
            var staffLevel = gameData.groundOps.staffLevels[code];
            if (staffLevel > 0) {
                var retentionCost = 0.3;
                if (gameData.funds >= retentionCost) {
                    gameData.funds -= retentionCost;
                    gameData.groundOps.staffLevels[code] = Math.max(0, staffLevel * 0.95);
                } else {
                    gameData.groundOps.staffLevels[code] = Math.max(0, staffLevel * 0.90);
                }
            }
            
            // 2. Volunteer Recruitment
            var offices = (gameData.groundOps.offices[code].weekOpened || []).length;
            if (offices > 0) {
                var baseRecruit = 0;
                if (offices === 1) baseRecruit = 8;
                else if (offices === 2) baseRecruit = 14;
                else if (offices === 3) baseRecruit = 18;
                else baseRecruit = 20;
                
                var staffMult = this.getStaffMultiplier(code);
                var newVols = baseRecruit * (1 + (0.5 * momentum)) * staffMult;
                
                gameData.groundOps.volunteerPools[code] = Math.min(500, gameData.groundOps.volunteerPools[code] + newVols);
            }
            
            // 3. Volunteer Attrition (-3%)
            var volPool = gameData.groundOps.volunteerPools[code];
            if (volPool > 0) {
                gameData.groundOps.volunteerPools[code] = Math.max(0, volPool * 0.97);
            }
        }
    }
};
