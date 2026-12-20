/* ============================================
   DECISION 2028 - ELECTION NIGHT
   ============================================ */

// 2024 presidential election results by state (R = Trump won, D = Harris won)
// Trump won all 2016 states + Nevada; Harris held the remaining blue states.
var RESULTS_2024 = {
    AL: 'R', AK: 'R', AZ: 'R', AR: 'R', CA: 'D', CO: 'D', CT: 'D',
    DE: 'D', FL: 'R', GA: 'R', HI: 'D', ID: 'R', IL: 'D', IN: 'R',
    IA: 'R', KS: 'R', KY: 'R', LA: 'R', ME: 'D', MD: 'D', MA: 'D',
    MI: 'R', MN: 'D', MS: 'R', MO: 'R', MT: 'R', NE: 'R', NV: 'R',
    NH: 'D', NJ: 'D', NM: 'D', NY: 'D', NC: 'R', ND: 'R', OH: 'R',
    OK: 'R', OR: 'D', PA: 'R', RI: 'D', SC: 'R', SD: 'R', TN: 'R',
    TX: 'R', UT: 'R', VT: 'D', VA: 'D', WA: 'D', WV: 'R', WI: 'R',
    WY: 'R', DC: 'D'
};

// 2024 congressional-district presidential winners for the two states that
// allocate electoral votes by district.
var DISTRICT_RESULTS_2024 = {
    'NE-1': 'R', 'NE-2': 'D', 'NE-3': 'R',
    'ME-1': 'D', 'ME-2': 'R'
};

var DEFAULT_EXPECTED_TURNOUT_RATE = 0.56;
// Coalition turnout is stored as a 0-1 rate; multiply by this for display.
var COALITION_BASE_TURNOUT_PCT = 100;
var DEFAULT_INTEREST_GROUP_TURNOUT_RATE = 0.6;
var VICTORY_CLEAR_EV_THRESHOLD = 300;
var VICTORY_LANDSLIDE_EV_THRESHOLD = 350;
var VICTORY_CLEAR_MARGIN_THRESHOLD = 30;
var VICTORY_LANDSLIDE_MARGIN_THRESHOLD = 80;

// Inactive voter turnout constants
var INACTIVE_VOTER_BASE_TURNOUT_RATE = 0.35;  // Registered but inactive voters typically have ~35% turnout
var MAX_INACTIVE_VOTER_TURNOUT = 0.8;         // Cap inactive voter turnout at 80% even with populist boost
var POPULIST_INACTIVE_VOTER_BOOST = 0.15;     // Populist candidates can boost inactive turnout by up to 15%
var BASELINE_INACTIVE_VOTER_BOOST = 0.05;     // Small baseline boost (5%) without populist candidates

// Determine if a candidate is populist/outsider (boosts inactive voter turnout)
// Third-party candidates are typically populist/outsiders as they represent non-mainstream positions
function isPopulistCandidate(candidate) {
    if (!candidate) return false;

    // Look up full candidate profile to check factionId and other attributes
    var fullCand = null;
    if (typeof _buildCandidateByIdMap === 'function') {
        var map = _buildCandidateByIdMap();
        fullCand = map[candidate.id];
    }

    // Third party candidates are typically populist/outsiders
    var party = (fullCand && fullCand.party) || candidate.party;
    if (party && party !== 'D' && party !== 'R') {
        return true;
    }

    // Check for populist/outsider factions
    var faction = fullCand && fullCand.factionId;
    if (faction === 'populist_right' || faction === 'america_first_conservative' || faction === 'outsider_leftist' || faction === 'activist_left') {
        return true;
    }

    if (candidate.ideology === 'populist' || candidate.position === 'outsider') {
        return true;
    }

    return false;
}

// Calculate inactive voter turnout boost based on populist candidates in the race
// Inactive voters (registered but don't regularly vote) are more likely to participate
// when populist or outsider candidates are running
function getInactiveVoterTurnoutBoost(county) {
    if (!county || typeof Counties === 'undefined') {
        return 0;
    }

    var inactiveCount = Counties.getCountyInactiveVoters(county);
    if (inactiveCount <= 0) return 0;

    var activeCount = Counties.getCountyRegisteredVoters(county);
    if (activeCount <= 0) return 0;

    // Calculate proportion of voters who are inactive
    var inactiveRatio = inactiveCount / (activeCount + inactiveCount);

    // Check which candidates in the race are populist
    var hasPopulist = false;
    var activeCandidates = (typeof _buildActiveCandidatesList === 'function')
        ? _buildActiveCandidatesList() : [];

    for (var i = 0; i < activeCandidates.length; i++) {
        if (isPopulistCandidate(activeCandidates[i])) {
            hasPopulist = true;
            break;
        }
    }

    // If there's a populist candidate, inactive voters are more likely to turn out
    // Boost is proportional to the share of inactive voters and presence of populist candidates
    if (hasPopulist) {
        // Boost can be 5-15% (up to 15% × inactive voter ratio) based on inactive voter share
        return inactiveRatio * POPULIST_INACTIVE_VOTER_BOOST;
    }

    // Small baseline boost (up to 5%) even without populist candidate
    return inactiveRatio * BASELINE_INACTIVE_VOTER_BOOST;
}

var EXIT_POLL_COHORTS_2026 = {
    "all": {
        "id": "all",
        "name": "All Voters",
        "shareOfElectorate": 100,
        "dem": 56.1,
        "rep": 42.4,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 19,
                "rep": 79
            },
            {
                "name": "The economy",
                "share": 39,
                "dem": 53,
                "rep": 45
            },
            {
                "name": "Foreign policy",
                "share": 4,
                "dem": 48,
                "rep": 49
            },
            {
                "name": "Healthcare",
                "share": 8,
                "dem": 67,
                "rep": 30
            },
            {
                "name": "Immigration",
                "share": 13,
                "dem": 10,
                "rep": 89
            },
            {
                "name": "The state of democracy",
                "share": 33,
                "dem": 80,
                "rep": 19
            }
        ],
        "tariffs": {
            "helped": 21,
            "hurt": 66,
            "noDiff": 12
        },
        "iranWar": {
            "right": 36,
            "wrong": 64
        },
        "dataCenters": {
            "favor": 23,
            "oppose": 76
        },
        "abortion": {
            "legalAll": 28,
            "legalMost": 37,
            "illegalMost": 26,
            "illegalAll": 9,
            "legal": 64,
            "illegal": 35
        },
        "checks": {
            "tooMuch": 9,
            "notEnough": 72,
            "rightAmount": 19
        },
        "maha": {
            "support": 29,
            "oppose": 40,
            "unsure": 31
        },
        "fedHealthcare": {
            "biggerRole": 61,
            "smallerRole": 21,
            "sameRole": 18
        }
    },
    "white": {
        "id": "white",
        "name": "White Voters",
        "shareOfElectorate": 73,
        "dem": 50.1,
        "rep": 48.4,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 8,
                "rep": 91
            },
            {
                "name": "The economy",
                "share": 36,
                "dem": 43,
                "rep": 55
            },
            {
                "name": "Foreign policy",
                "share": 4,
                "dem": 45,
                "rep": 52
            },
            {
                "name": "Healthcare",
                "share": 8,
                "dem": 61,
                "rep": 37
            },
            {
                "name": "Immigration",
                "share": 15,
                "dem": 5,
                "rep": 95
            },
            {
                "name": "The state of democracy",
                "share": 35,
                "dem": 77,
                "rep": 22
            }
        ],
        "tariffs": {
            "helped": 24,
            "hurt": 62,
            "noDiff": 13
        },
        "iranWar": {
            "right": 40,
            "wrong": 59
        },
        "dataCenters": {
            "favor": 24,
            "oppose": 76
        },
        "abortion": {
            "legalAll": 26,
            "legalMost": 36,
            "illegalMost": 28,
            "illegalAll": 10,
            "legal": 62,
            "illegal": 38
        },
        "checks": {
            "tooMuch": 9,
            "notEnough": 68,
            "rightAmount": 22
        },
        "maha": {
            "support": 32,
            "oppose": 40,
            "unsure": 29
        },
        "fedHealthcare": {
            "biggerRole": 57,
            "smallerRole": 23,
            "sameRole": 19
        }
    },
    "black": {
        "id": "black",
        "name": "Black Voters",
        "shareOfElectorate": 9,
        "dem": 90.6,
        "rep": 8.4,
        "topIssues": [
            {
                "name": "Crime",
                "share": 4,
                "dem": 79,
                "rep": 19
            },
            {
                "name": "The economy",
                "share": 51,
                "dem": 91,
                "rep": 8
            },
            {
                "name": "Foreign policy",
                "share": 1,
                "dem": 76,
                "rep": 21
            },
            {
                "name": "Healthcare",
                "share": 11,
                "dem": 92,
                "rep": 6
            },
            {
                "name": "Immigration",
                "share": 4,
                "dem": 56,
                "rep": 42
            },
            {
                "name": "The state of democracy",
                "share": 29,
                "dem": 96,
                "rep": 4
            }
        ],
        "tariffs": {
            "helped": 6,
            "hurt": 86,
            "noDiff": 7
        },
        "iranWar": {
            "right": 12,
            "wrong": 88
        },
        "dataCenters": {
            "favor": 19,
            "oppose": 81
        },
        "abortion": {
            "legalAll": 38,
            "legalMost": 41,
            "illegalMost": 14,
            "illegalAll": 6,
            "legal": 80,
            "illegal": 20
        },
        "checks": {
            "tooMuch": 5,
            "notEnough": 89,
            "rightAmount": 5
        },
        "maha": {
            "support": 14,
            "oppose": 44,
            "unsure": 41
        },
        "fedHealthcare": {
            "biggerRole": 80,
            "smallerRole": 9,
            "sameRole": 10
        }
    },
    "hispanic": {
        "id": "hispanic",
        "name": "Hispanic Voters",
        "shareOfElectorate": 10,
        "dem": 64.6,
        "rep": 33.0,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 27,
                "rep": 71
            },
            {
                "name": "The economy",
                "share": 45,
                "dem": 64,
                "rep": 34
            },
            {
                "name": "Foreign policy",
                "share": 3,
                "dem": 54,
                "rep": 42
            },
            {
                "name": "Healthcare",
                "share": 8,
                "dem": 77,
                "rep": 20
            },
            {
                "name": "Immigration",
                "share": 15,
                "dem": 39,
                "rep": 60
            },
            {
                "name": "The state of democracy",
                "share": 26,
                "dem": 84,
                "rep": 15
            }
        ],
        "tariffs": {
            "helped": 15,
            "hurt": 73,
            "noDiff": 11
        },
        "iranWar": {
            "right": 28,
            "wrong": 71
        },
        "dataCenters": {
            "favor": 23,
            "oppose": 77
        },
        "abortion": {
            "legalAll": 32,
            "legalMost": 36,
            "illegalMost": 22,
            "illegalAll": 10,
            "legal": 68,
            "illegal": 32
        },
        "checks": {
            "tooMuch": 7,
            "notEnough": 80,
            "rightAmount": 13
        },
        "maha": {
            "support": 25,
            "oppose": 39,
            "unsure": 37
        },
        "fedHealthcare": {
            "biggerRole": 70,
            "smallerRole": 16,
            "sameRole": 14
        }
    },
    "men": {
        "id": "men",
        "name": "Men Voters",
        "shareOfElectorate": 47,
        "dem": 51.0,
        "rep": 47.0,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 11,
                "rep": 87
            },
            {
                "name": "The economy",
                "share": 38,
                "dem": 49,
                "rep": 49
            },
            {
                "name": "Foreign policy",
                "share": 5,
                "dem": 47,
                "rep": 50
            },
            {
                "name": "Healthcare",
                "share": 6,
                "dem": 64,
                "rep": 33
            },
            {
                "name": "Immigration",
                "share": 15,
                "dem": 5,
                "rep": 93
            },
            {
                "name": "The state of democracy",
                "share": 32,
                "dem": 77,
                "rep": 22
            }
        ],
        "tariffs": {
            "helped": 25,
            "hurt": 62,
            "noDiff": 13
        },
        "iranWar": {
            "right": 40,
            "wrong": 60
        },
        "dataCenters": {
            "favor": 30,
            "oppose": 69
        },
        "abortion": {
            "legalAll": 22,
            "legalMost": 38,
            "illegalMost": 31,
            "illegalAll": 10,
            "legal": 60,
            "illegal": 40
        },
        "checks": {
            "tooMuch": 11,
            "notEnough": 68,
            "rightAmount": 21
        },
        "maha": {
            "support": 31,
            "oppose": 41,
            "unsure": 28
        },
        "fedHealthcare": {
            "biggerRole": 56,
            "smallerRole": 26,
            "sameRole": 18
        }
    },
    "women": {
        "id": "women",
        "name": "Women Voters",
        "shareOfElectorate": 53,
        "dem": 60.0,
        "rep": 39.0,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 26,
                "rep": 73
            },
            {
                "name": "The economy",
                "share": 40,
                "dem": 56,
                "rep": 42
            },
            {
                "name": "Foreign policy",
                "share": 3,
                "dem": 51,
                "rep": 47
            },
            {
                "name": "Healthcare",
                "share": 9,
                "dem": 69,
                "rep": 29
            },
            {
                "name": "Immigration",
                "share": 12,
                "dem": 15,
                "rep": 84
            },
            {
                "name": "The state of democracy",
                "share": 34,
                "dem": 81,
                "rep": 18
            }
        ],
        "tariffs": {
            "helped": 18,
            "hurt": 69,
            "noDiff": 12
        },
        "iranWar": {
            "right": 32,
            "wrong": 67
        },
        "dataCenters": {
            "favor": 17,
            "oppose": 82
        },
        "abortion": {
            "legalAll": 33,
            "legalMost": 36,
            "illegalMost": 23,
            "illegalAll": 9,
            "legal": 68,
            "illegal": 31
        },
        "checks": {
            "tooMuch": 7,
            "notEnough": 75,
            "rightAmount": 17
        },
        "maha": {
            "support": 27,
            "oppose": 39,
            "unsure": 34
        },
        "fedHealthcare": {
            "biggerRole": 66,
            "smallerRole": 16,
            "sameRole": 18
        }
    },
    "whitewcollege": {
        "id": "whitewcollege",
        "name": "White w/College Voters",
        "shareOfElectorate": 35,
        "dem": 61.0,
        "rep": 37.5,
        "topIssues": [
            {
                "name": "Crime",
                "share": 2,
                "dem": 8,
                "rep": 90
            },
            {
                "name": "The economy",
                "share": 33,
                "dem": 51,
                "rep": 47
            },
            {
                "name": "Foreign policy",
                "share": 5,
                "dem": 51,
                "rep": 46
            },
            {
                "name": "Healthcare",
                "share": 8,
                "dem": 72,
                "rep": 27
            },
            {
                "name": "Immigration",
                "share": 11,
                "dem": 8,
                "rep": 91
            },
            {
                "name": "The state of democracy",
                "share": 41,
                "dem": 85,
                "rep": 14
            }
        ],
        "tariffs": {
            "helped": 17,
            "hurt": 72,
            "noDiff": 10
        },
        "iranWar": {
            "right": 30,
            "wrong": 70
        },
        "dataCenters": {
            "favor": 23,
            "oppose": 77
        },
        "abortion": {
            "legalAll": 30,
            "legalMost": 40,
            "illegalMost": 22,
            "illegalAll": 7,
            "legal": 70,
            "illegal": 30
        },
        "checks": {
            "tooMuch": 6,
            "notEnough": 74,
            "rightAmount": 19
        },
        "maha": {
            "support": 24,
            "oppose": 51,
            "unsure": 25
        },
        "fedHealthcare": {
            "biggerRole": 63,
            "smallerRole": 21,
            "sameRole": 16
        }
    },
    "whitenocollege": {
        "id": "whitenocollege",
        "name": "White no College Voters",
        "shareOfElectorate": 37,
        "dem": 39.6,
        "rep": 58.4,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 8,
                "rep": 91
            },
            {
                "name": "The economy",
                "share": 39,
                "dem": 37,
                "rep": 61
            },
            {
                "name": "Foreign policy",
                "share": 3,
                "dem": 36,
                "rep": 61
            },
            {
                "name": "Healthcare",
                "share": 7,
                "dem": 51,
                "rep": 46
            },
            {
                "name": "Immigration",
                "share": 18,
                "dem": 3,
                "rep": 96
            },
            {
                "name": "The state of democracy",
                "share": 29,
                "dem": 67,
                "rep": 32
            }
        ],
        "tariffs": {
            "helped": 30,
            "hurt": 53,
            "noDiff": 16
        },
        "iranWar": {
            "right": 50,
            "wrong": 50
        },
        "dataCenters": {
            "favor": 25,
            "oppose": 75
        },
        "abortion": {
            "legalAll": 21,
            "legalMost": 32,
            "illegalMost": 34,
            "illegalAll": 12,
            "legal": 54,
            "illegal": 46
        },
        "checks": {
            "tooMuch": 12,
            "notEnough": 63,
            "rightAmount": 25
        },
        "maha": {
            "support": 39,
            "oppose": 29,
            "unsure": 32
        },
        "fedHealthcare": {
            "biggerRole": 53,
            "smallerRole": 25,
            "sameRole": 22
        }
    },
    "electionday": {
        "id": "electionday",
        "name": "Election Day Voters",
        "shareOfElectorate": 55,
        "dem": 44.9,
        "rep": 52.6,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 18,
                "rep": 81
            },
            {
                "name": "The economy",
                "share": 42,
                "dem": 44,
                "rep": 54
            },
            {
                "name": "Foreign policy",
                "share": 4,
                "dem": 40,
                "rep": 56
            },
            {
                "name": "Healthcare",
                "share": 8,
                "dem": 57,
                "rep": 40
            },
            {
                "name": "Immigration",
                "share": 16,
                "dem": 7,
                "rep": 92
            },
            {
                "name": "The state of democracy",
                "share": 27,
                "dem": 70,
                "rep": 28
            }
        ],
        "tariffs": {
            "helped": 26,
            "hurt": 58,
            "noDiff": 15
        },
        "iranWar": {
            "right": 43,
            "wrong": 56
        },
        "dataCenters": {
            "favor": 24,
            "oppose": 75
        },
        "abortion": {
            "legalAll": 22,
            "legalMost": 34,
            "illegalMost": 32,
            "illegalAll": 11,
            "legal": 56,
            "illegal": 43
        },
        "checks": {
            "tooMuch": 10,
            "notEnough": 66,
            "rightAmount": 24
        },
        "maha": {
            "support": 34,
            "oppose": 33,
            "unsure": 33
        },
        "fedHealthcare": {
            "biggerRole": 54,
            "smallerRole": 25,
            "sameRole": 20
        }
    },
    "early": {
        "id": "early",
        "name": "Early Voters",
        "shareOfElectorate": 45,
        "dem": 64.1,
        "rep": 34.9,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 21,
                "rep": 78
            },
            {
                "name": "The economy",
                "share": 36,
                "dem": 61,
                "rep": 38
            },
            {
                "name": "Foreign policy",
                "share": 4,
                "dem": 55,
                "rep": 43
            },
            {
                "name": "Healthcare",
                "share": 8,
                "dem": 74,
                "rep": 23
            },
            {
                "name": "Immigration",
                "share": 12,
                "dem": 13,
                "rep": 86
            },
            {
                "name": "The state of democracy",
                "share": 38,
                "dem": 84,
                "rep": 15
            }
        ],
        "tariffs": {
            "helped": 17,
            "hurt": 72,
            "noDiff": 10
        },
        "iranWar": {
            "right": 31,
            "wrong": 69
        },
        "dataCenters": {
            "favor": 23,
            "oppose": 77
        },
        "abortion": {
            "legalAll": 32,
            "legalMost": 38,
            "illegalMost": 22,
            "illegalAll": 8,
            "legal": 70,
            "illegal": 30
        },
        "checks": {
            "tooMuch": 8,
            "notEnough": 77,
            "rightAmount": 16
        },
        "maha": {
            "support": 25,
            "oppose": 46,
            "unsure": 29
        },
        "fedHealthcare": {
            "biggerRole": 67,
            "smallerRole": 18,
            "sameRole": 16
        }
    },
    "age18_29": {
        "id": "age18_29",
        "name": "18\u201329 Voters",
        "shareOfElectorate": 11,
        "dem": 73.6,
        "rep": 23.9,
        "topIssues": [
            {
                "name": "Crime",
                "share": 2,
                "dem": 30,
                "rep": 64
            },
            {
                "name": "The economy",
                "share": 43,
                "dem": 71,
                "rep": 26
            },
            {
                "name": "Foreign policy",
                "share": 5,
                "dem": 66,
                "rep": 31
            },
            {
                "name": "Healthcare",
                "share": 11,
                "dem": 84,
                "rep": 14
            },
            {
                "name": "Immigration",
                "share": 10,
                "dem": 37,
                "rep": 61
            },
            {
                "name": "The state of democracy",
                "share": 28,
                "dem": 92,
                "rep": 7
            }
        ],
        "tariffs": {
            "helped": 10,
            "hurt": 82,
            "noDiff": 8
        },
        "iranWar": {
            "right": 18,
            "wrong": 82
        },
        "dataCenters": {
            "favor": 11,
            "oppose": 89
        },
        "abortion": {
            "legalAll": 43,
            "legalMost": 32,
            "illegalMost": 15,
            "illegalAll": 10,
            "legal": 75,
            "illegal": 25
        },
        "checks": {
            "tooMuch": 5,
            "notEnough": 82,
            "rightAmount": 13
        },
        "maha": {
            "support": 18,
            "oppose": 46,
            "unsure": 36
        },
        "fedHealthcare": {
            "biggerRole": 72,
            "smallerRole": 15,
            "sameRole": 13
        }
    },
    "age18_44": {
        "id": "age18_44",
        "name": "18\u201344 Voters",
        "shareOfElectorate": 30,
        "dem": 66.7,
        "rep": 30.8,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 31,
                "rep": 65
            },
            {
                "name": "The economy",
                "share": 44,
                "dem": 62,
                "rep": 36
            },
            {
                "name": "Foreign policy",
                "share": 5,
                "dem": 58,
                "rep": 39
            },
            {
                "name": "Healthcare",
                "share": 10,
                "dem": 78,
                "rep": 19
            },
            {
                "name": "Immigration",
                "share": 10,
                "dem": 25,
                "rep": 73
            },
            {
                "name": "The state of democracy",
                "share": 28,
                "dem": 89,
                "rep": 9
            }
        ],
        "tariffs": {
            "helped": 13,
            "hurt": 76,
            "noDiff": 10
        },
        "iranWar": {
            "right": 23,
            "wrong": 77
        },
        "dataCenters": {
            "favor": 15,
            "oppose": 85
        },
        "abortion": {
            "legalAll": 37,
            "legalMost": 34,
            "illegalMost": 20,
            "illegalAll": 9,
            "legal": 71,
            "illegal": 29
        },
        "checks": {
            "tooMuch": 6,
            "notEnough": 79,
            "rightAmount": 15
        },
        "maha": {
            "support": 21,
            "oppose": 47,
            "unsure": 31
        },
        "fedHealthcare": {
            "biggerRole": 67,
            "smallerRole": 19,
            "sameRole": 14
        }
    },
    "age65": {
        "id": "age65",
        "name": "65+ Voters",
        "shareOfElectorate": 36,
        "dem": 50.4,
        "rep": 49.0,
        "topIssues": [
            {
                "name": "Crime",
                "share": 3,
                "dem": 9,
                "rep": 90
            },
            {
                "name": "The economy",
                "share": 31,
                "dem": 46,
                "rep": 52
            },
            {
                "name": "Foreign policy",
                "share": 4,
                "dem": 45,
                "rep": 53
            },
            {
                "name": "Healthcare",
                "share": 6,
                "dem": 61,
                "rep": 38
            },
            {
                "name": "Immigration",
                "share": 16,
                "dem": 4,
                "rep": 95
            },
            {
                "name": "The state of democracy",
                "share": 40,
                "dem": 74,
                "rep": 26
            }
        ],
        "tariffs": {
            "helped": 26,
            "hurt": 60,
            "noDiff": 13
        },
        "iranWar": {
            "right": 45,
            "wrong": 55
        },
        "dataCenters": {
            "favor": 29,
            "oppose": 70
        },
        "abortion": {
            "legalAll": 22,
            "legalMost": 37,
            "illegalMost": 31,
            "illegalAll": 10,
            "legal": 59,
            "illegal": 40
        },
        "checks": {
            "tooMuch": 11,
            "notEnough": 68,
            "rightAmount": 21
        },
        "maha": {
            "support": 34,
            "oppose": 36,
            "unsure": 30
        },
        "fedHealthcare": {
            "biggerRole": 57,
            "smallerRole": 21,
            "sameRole": 22
        }
    }
};

var Election = {
    currentExitPollFilter: 'all',
    latestAnalysisData: null,
    time: 17.5,
    speed: 1,
    paused: false,
    interval: null,
    mapMode: 'leader',
    analysisMode: false,
    demEV: 0,
    repEV: 0,
    thirdPartyEV: 0,
    winnerShown: false,
    allVotesCounted: false,
    nationalPopularVotes: { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 },
    totalReportedVotes: 0,
    stateCallAllocations: {},
    historicalMargins: {},
    historicalYears: [],
    selectedShiftYear: 2024,
    historicalDataLoaded: false,
    historicalDataLoading: false,
    preAnalysisPaused: false,
    preAnalysisMapMode: 'leader',
    shiftStateCache: {},
    shiftCountyCache: {},
    countyWinners2024: {},
    historicalCandidateMeta: {},
    finalAnalysis: null,
    animationFrameId: null,
    lastFrameTime: 0,
    countiesByState: {},
    statePollCloseTimes: {},
    pollCloseSchedules: [],
    stateSvgMap: {},
    countySvgMap: null,
    countySvgMapState: null,
    lastNextCloseHtml: '',
    _lastSidebarRenderTime: 0,
    _lastRenderedVotes: -1,
    _fipsMap: null,
    // Year-specific, human-curated Wikimedia Commons portraits. The generic
    // candidate metadata remains the fallback for years without a dedicated
    // portrait; these paths are intentionally kept separate from vote data.
    historicalPortraits: {
        2000: {
            'AL GORE|D': 'images/historical/gore00.jpg',
            'GEORGE W. BUSH|R': 'images/historical/bush00.jpg',
            'RALPH NADER|G': 'images/historical/nader00.jpg'
        },
        2004: {
            'GEORGE W. BUSH|R': 'images/historical/bush04.jpg',
            'JOHN KERRY|D': 'images/historical/kerry04.jpg'
        },
        2008: {
            'BARACK OBAMA|D': 'images/historical/obama08.jpg',
            'JOHN MCCAIN|R': 'images/historical/mccain08.jpg'
        },
        2012: {
            'BARACK OBAMA|D': 'images/historical/obama12.jpg',
            'MITT ROMNEY|R': 'images/historical/romney12.jpg'
        },
        2016: {
            'HILLARY CLINTON|D': 'images/historical/clinton16.jpg',
            'DONALD TRUMP|R': 'images/historical/trump16.jpg',
            'DONALD J TRUMP|R': 'images/historical/trump16.jpg'
        },
        2020: {
            'JOSEPH R BIDEN JR|D': 'images/historical/biden20.jpg',
            'DONALD TRUMP|R': 'images/historical/trump20.jpg',
            'DONALD J TRUMP|R': 'images/historical/trump20.jpg',
            'JO JORGENSEN|L': 'images/historical/jorgensen20.jpg'
        },
        2024: {
            'KAMALA D HARRIS|D': 'images/historical/harris24.jpg',
            'DONALD TRUMP|R': 'images/historical/trump24.jpg',
            'DONALD J TRUMP|R': 'images/historical/trump24.jpg',
            'CHASE OLIVER|L': 'images/historical/oliver24.jpg'
        }
    },

    start: function () {
        var self = this;
        this.time = 17.5;
        this.demEV = 0;
        this.repEV = 0;
        this.thirdPartyEV = 0;
        this.winnerShown = false;
        this.allVotesCounted = false;
        this.nationalPopularVotes = { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 };
        this.totalReportedVotes = 0;
        this.stateCallAllocations = {};
        this.analysisMode = false;
        this.preAnalysisPaused = false;
        this.preAnalysisMapMode = 'leader';
        this.selectedShiftYear = 2024;
        this.historicalMargins = {};
        this.historicalYears = [];
        this.historicalDataLoaded = false;
        this.historicalDataLoading = false;
        this.shiftStateCache = {};
        this.shiftCountyCache = {};
        this.finalAnalysis = null;

        this.resetAnalysisUI();

        this.stateSvgMap = {};
        this.countySvgMap = null;
        this.countySvgMapState = null;
        this.countiesByState = {};
        this.statePollCloseTimes = {};
        this.pollCloseSchedules = [];
        this.lastNextCloseHtml = '';
        this._lastSidebarRenderTime = 0;
        this._lastRenderedVotes = -1;

        if (typeof STATES !== 'undefined') {
            for (var sc in STATES) {
                this.countiesByState[sc] = [];
            }
        }

        // Initialize county-level reporting data with staggered schedules
        if (typeof Counties !== 'undefined' && Counties.countyData) {
            var stateExpectedTotals = {};
            var buckets = {};
            var stateCloseTimes = {};

            for (var fips in Counties.countyData) {
                var county = Counties.countyData[fips];
                county.reportedPct = 0;
                county._lastReportedPct = 0;
                county.reportedVotes = { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 };
                county.marginOfError = null;
                county.pollsClosed = false;
                county.pollCloseTime = null;
                county.reportingSchedule = [];
                county.nextBatchIndex = 0;
                county.reportingProfile = null;
                county.expectedVotes = 0;
                county.called = false;
                county.calledFor = null;

                // Find this county's state
                var cfips = fips.padStart(5, '0');
                var cStateFips = cfips.substring(0, 2);
                var cStateCode = this.getStateCodeFromFips(cStateFips);
                county._cfips = cfips;
                county._cStateFips = cStateFips;
                county._stateCode = cStateCode;

                var cCloseTime = this.getCountyPollCloseTime(cfips, cStateCode);
                county.pollCloseTime = cCloseTime;

                county.reportingProfile = this.getReportingProfile(county);
                county.reportingSchedule = this.buildCountyReportingSchedule(county, cCloseTime, cfips);
                county.nextBatchIndex = 0;
                county.expectedVotes = this.getCountyExpectedVotes(county);

                if (cStateCode) {
                    stateExpectedTotals[cStateCode] = (stateExpectedTotals[cStateCode] || 0) + county.expectedVotes;
                    if (this.countiesByState[cStateCode]) {
                        this.countiesByState[cStateCode].push(county);
                    }
                    var curMax = this.statePollCloseTimes[cStateCode];
                    this.statePollCloseTimes[cStateCode] = (curMax === undefined ? cCloseTime : Math.max(curMax, cCloseTime));

                    if (!stateCloseTimes[cStateCode]) stateCloseTimes[cStateCode] = {};
                    var bKey = cCloseTime.toFixed(2);
                    stateCloseTimes[cStateCode][bKey] = true;
                    if (!buckets[bKey]) buckets[bKey] = { time: cCloseTime, states: {}, count: 0 };
                    buckets[bKey].states[cStateCode] = true;
                    buckets[bKey].count += 1;
                }
            }

            for (var stateCode in stateExpectedTotals) {
                if (gameData.states[stateCode]) {
                    gameData.states[stateCode].expectedVotes = stateExpectedTotals[stateCode];
                }
            }

            var schedules = [];
            var sortedKeys = Object.keys(buckets).sort(function (a, b) { return parseFloat(a) - parseFloat(b); });
            for (var k = 0; k < sortedKeys.length; k++) {
                var keyStr = sortedKeys[k];
                var bucket = buckets[keyStr];
                var stateList = [];
                for (var st in bucket.states) {
                    var isSplit = Object.keys(stateCloseTimes[st] || {}).length > 1;
                    stateList.push(isSplit ? (st + ' (Split)') : st);
                }
                schedules.push({
                    time: bucket.time,
                    count: bucket.count,
                    stateListStr: stateList.join(', ')
                });
            }
            this.pollCloseSchedules = schedules;
        }

        for (var code in gameData.states) {
            var s = gameData.states[code];
            s.reportedPct = 0;
            s.reportedVotes = { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 };
            s.called = false;
            s.calledFor = null;
            s.callSource = null;
            s.countSpeed = 1.0;
            s.pollsClosed = false;

            // Close margin states count slower
            if (Math.abs(s.margin) < 3) {
                s.countSpeed = 0.6;
            }
        }

        document.getElementById('elec-dem-name').innerText = gameData.demTicket.pres ? gameData.demTicket.pres.name.toUpperCase() : 'DEMOCRAT';
        document.getElementById('elec-rep-name').innerText = gameData.repTicket.pres ? gameData.repTicket.pres.name.toUpperCase() : 'REPUBLICAN';
        document.getElementById('elec-dem-img').src = gameData.demTicket.pres ? gameData.demTicket.pres.img : 'images/scenario.jpg';
        document.getElementById('elec-rep-img').src = gameData.repTicket.pres ? gameData.repTicket.pres.img : 'images/scenario.jpg';

        var feedContent = document.getElementById('election-feed-content');
        if (feedContent) feedContent.innerHTML = '';
        var raceCallsContent = document.getElementById('race-calls-content');
        if (raceCallsContent) raceCallsContent.innerHTML = '';

        // Load 2024 election data for shift map mode
        this.load2024Data();
        this.loadHistoricalData();
        this.populateAnalysisYearSelect();

        // v2 Bug Fix #2: Apply interest group adjustments before election night
        if (typeof applyInterestGroupAdjustments === 'function') {
            for (var igCode in gameData.states) {
                applyInterestGroupAdjustments(igCode);
            }
        }
        // v2: Apply weather modifier for election week
        if (gameData.weatherModifier && typeof Counties !== 'undefined' && Counties.countyData) {
            for (var wfips in Counties.countyData) {
                var wCounty = Counties.countyData[wfips];
                if (wCounty && wCounty.turnout) {
                    var weatherDelta = (Math.random() - 0.5) * 0.04 * (gameData.weatherModifier || 0);
                    wCounty.turnout.player = Math.max(0.5, (wCounty.turnout.player || 1.0) + weatherDelta);
                }
            }
        }

        this.loadElectionMap();
        this.updateNationalPopularVote();
        this.updateDisplay();
        this.updatePollClosingsNext();

        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
        this.startRenderLoop();
    },

    startRenderLoop: function () {
        var self = this;
        if (this.animationFrameId) {
            var cancelAnim = (typeof window !== 'undefined' && window.cancelAnimationFrame) ? window.cancelAnimationFrame.bind(window) : clearTimeout;
            cancelAnim(this.animationFrameId);
            this.animationFrameId = null;
        }
        var reqAnim = (typeof window !== 'undefined' && window.requestAnimationFrame) ? window.requestAnimationFrame.bind(window) : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
        this.lastFrameTime = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        function frame(time) {
            if (!time) time = (typeof performance !== 'undefined' ? performance.now() : Date.now());
            var elapsedSec = (time - (self.lastFrameTime || time)) / 1000;
            self.lastFrameTime = time;
            if (elapsedSec < 0) elapsedSec = 0;
            if (elapsedSec > 0.1) elapsedSec = 0.1;

            if (!self.paused && !self.allVotesCounted) {
                self.tick(elapsedSec);
            }

            if (!self.allVotesCounted) {
                self.animationFrameId = reqAnim(frame);
            } else {
                self.animationFrameId = null;
            }
        }
        this.animationFrameId = reqAnim(frame);
    },

    tick: function (elapsedSec) {
        if (typeof elapsedSec !== 'number' || elapsedSec <= 0) elapsedSec = 0.01667;
        this.time += 0.05 * elapsedSec * this.speed;

        // Update county-level vote counts using staggered reporting schedules
        if (typeof Counties !== 'undefined' && Counties.countyData) {
            var stateAggregateSeen = {};
            var anyCountyChanged = false;

            for (var fips in Counties.countyData) {
                var county = Counties.countyData[fips];
                var cCloseTime = county.pollCloseTime;

                if (this.time < cCloseTime) continue;

                var stateCode = county._stateCode;
                if (!county.pollsClosed) {
                    county.pollsClosed = true;
                    if (stateCode && gameData.states[stateCode]) {
                        if (!gameData.states[stateCode].pollsClosed) {
                            gameData.states[stateCode].pollsClosed = true;
                            this.pulseState(stateCode);
                        }
                    }
                    if (stateCode) stateAggregateSeen[stateCode] = true;
                    anyCountyChanged = true;
                }

                var prevReportedPct = county.reportedPct;
                if (county.reportedPct < 100 && county.reportingSchedule && county.reportingSchedule.length) {
                    while (county.nextBatchIndex < county.reportingSchedule.length &&
                        this.time >= county.reportingSchedule[county.nextBatchIndex].time) {
                        county.reportedPct = Math.min(100, county.reportedPct + county.reportingSchedule[county.nextBatchIndex].pct);
                        county.nextBatchIndex += 1;
                    }
                }

                if (this.time > 34.0 && county.reportedPct < 100) {
                    county.reportedPct = 100;
                }

                if (county.reportedPct !== prevReportedPct || county._lastReportedPct === undefined) {
                    county._lastReportedPct = county.reportedPct;
                    anyCountyChanged = true;
                    if (stateCode) stateAggregateSeen[stateCode] = true;

                    if (county.reportedPct > 0) {
                        if (!county.marginOfError) {
                            county.marginOfError = (Math.random() - 0.5) * 4; // ±2%
                        }

                        var reportingFactor = county.reportedPct / 100;
                        var errorFactor = 1.0 + (county.marginOfError / 100);
                        var decidedMultiplier = 1.0;

                        county.reportedVotes = this.calculateCountyReportedVotes(county, reportingFactor, decidedMultiplier, errorFactor);
                    }

                    if (county.reportedPct > 0 && !county.called) {
                        var countyCall = this.canCallCountyMathematically(county);
                        if (countyCall.canCall) {
                            county.called = true;
                            county.calledFor = countyCall.calledFor;
                        }
                    }
                }
            }

            // Aggregate county votes to states (only those with changes)
            for (var sc in stateAggregateSeen) {
                if (gameData.states[sc]) {
                    this.aggregateCountyVotes(sc);
                }
            }
        }
        if (anyCountyChanged) {
            this.updateNationalPopularVote();
        }

        // Check if all votes are counted
        var allCounted = true;
        for (var code in gameData.states) {
            var s = gameData.states[code];
            if (s.reportedPct < 100) {
                allCounted = false;
                break;
            }
        }

        if (allCounted && !this.allVotesCounted) {
            this.allVotesCounted = true;
            this.showFinalResults();
        }

        // Call states and reconcile calls dynamically based on latest actual results
        for (var code in gameData.states) {
            var s = gameData.states[code];
            if (!s) continue;
            if (!s.called && (s.reportedPct || 0) <= 0) {
                this.tryCallSafeStateAtPollClose(code, s);
            }
            if ((s.reportedPct || 0) <= 0) continue;

            if (!s.called || s.reportedPct >= 99.0 || (stateAggregateSeen && stateAggregateSeen[code])) {
                var callCheck = this.canCallStateMathematically(code, s);
                var currentWinner = callCheck.calledFor;

                if (!s.called) {
                    if (callCheck.canCall) {
                        s.called = true;
                        s.calledFor = currentWinner;
                        s.callSource = 'reported-results';
                        this.stateCallAllocations[code] = callCheck.allocation;
                        this.addFeedItem(callCheck.message || (s.name + ' called for ' + this.getPartyLabel(s.calledFor) + ' (' + s.ev + ' EV)'));
                        this.addRaceCall(code, s.calledFor);
                    }
                } else {
                    // Self-Correction & Reconciliation Guard:
                    // If a state was previously called, but vote counting reaches >= 99.0% or flips the plurality winner,
                    // NEVER let s.calledFor remain out of sync with the actual winner!
                    if (currentWinner && s.calledFor !== currentWinner) {
                        if (callCheck.canCall || s.reportedPct >= 99.0) {
                            console.warn('Reconciling race projection for ' + code + ': ' + s.calledFor + ' -> ' + currentWinner);
                            s.calledFor = currentWinner;
                            s.callSource = 'reported-results';
                            this.stateCallAllocations[code] = callCheck.allocation;
                            this.addFeedItem('⚠️ PROJECTION CORRECTION: ' + s.name + ' called for ' + this.getPartyLabel(currentWinner) + ' (' + s.ev + ' EV)');
                            this.updateRaceCallChip(code, currentWinner);
                        }
                    }
                }
            }
        }

        // Always keep electoral votes mathematically synced with current state calls
        this.recalculateElectoralVotes();

        this.updateDisplay();
        this.updatePollClosingsNext();
        this.colorElectionMap();

        if (gameData.electionCountyViewState) this.updateCountyElectionColors();

        // Show winner overlay when someone reaches 270 and ALL votes are counted
        if ((this.demEV >= 270 || this.repEV >= 270) && !this.winnerShown && allCounted) {
            this.showWinner();
        }

        if (this.updateHoveredTooltip) this.updateHoveredTooltip();
    },

    updateDisplay: function () {
        var timeStr = Utils.formatTime(this.time);
        var timeEl = document.getElementById('election-time');
        if (timeEl && timeEl.innerText !== timeStr) timeEl.innerText = timeStr;

        var demEvEl = document.getElementById('elec-dem-ev');
        if (demEvEl && demEvEl.innerText !== String(this.demEV)) demEvEl.innerText = this.demEV;

        var repEvEl = document.getElementById('elec-rep-ev');
        if (repEvEl && repEvEl.innerText !== String(this.repEV)) repEvEl.innerText = this.repEV;

        // Show third party EV count if applicable
        var thirdEvEl = document.getElementById('elec-third-ev');
        if (thirdEvEl) {
            if (gameData.thirdPartiesEnabled && this.thirdPartyEV > 0) {
                if (thirdEvEl.innerText !== String(this.thirdPartyEV)) thirdEvEl.innerText = this.thirdPartyEV;
                thirdEvEl.parentElement.classList.remove('hidden');
            } else {
                thirdEvEl.parentElement.classList.add('hidden');
            }
        }

        // Calculate bar widths - 269 is the exact middle (50%)
        // Each EV = (1/538) * 100% of the total width
        var demWidth = ((this.demEV / 538) * 100).toFixed(2) + '%';
        var repWidth = ((this.repEV / 538) * 100).toFixed(2) + '%';

        var demBar = document.getElementById('elec-bar-dem');
        if (demBar && demBar.style.width !== demWidth) demBar.style.width = demWidth;
        var repBar = document.getElementById('elec-bar-rep');
        if (repBar && repBar.style.width !== repWidth) repBar.style.width = repWidth;

        // If third parties are enabled and have EVs, show them
        var thirdPartyBar = document.getElementById('elec-bar-third');
        if (thirdPartyBar) {
            if (gameData.thirdPartiesEnabled && this.thirdPartyEV > 0) {
                var thirdWidth = ((this.thirdPartyEV / 538) * 100).toFixed(2) + '%';
                if (thirdPartyBar.style.width !== thirdWidth) thirdPartyBar.style.width = thirdWidth;
                thirdPartyBar.style.display = 'block';
            } else {
                thirdPartyBar.style.display = 'none';
            }
        }

        var nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        var votesChanged = (this.totalReportedVotes !== this._lastRenderedVotes);
        var timeThrottleElapsed = (nowMs - (this._lastSidebarRenderTime || 0)) > 66; // ~15 FPS max for sidebar DOM rebuilding
        if (votesChanged || timeThrottleElapsed) {
            this._lastSidebarRenderTime = nowMs;
            this._lastRenderedVotes = this.totalReportedVotes;
            this.updateNationalPopularVoteDisplay();
            this.updateThirdPartyTracker();

            // Live-update sidebar views
            if (gameData.electionCountyViewState && gameData.electionSelectedCounty) {
                this.showCountyDetail(gameData.electionSelectedCounty);
            } else if (gameData.electionSelectedState) {
                this.selectState(gameData.electionSelectedState);
            } else {
                this.showNationalSummary();
            }
        }
    },

    getCountyRegisteredVoters: function (county) {
        // Prefer to use Counties function which checks voter roll data first
        if (typeof Counties !== 'undefined' && typeof Counties.getCountyRegisteredVoters === 'function') {
            return Counties.getCountyRegisteredVoters(county);
        }
        // Fallback to direct property
        var reg = county && county.regVoters;
        if (typeof reg === 'number' && isFinite(reg) && reg > 0) {
            return reg;
        }
        var pop = county && county.p ? county.p : 0;
        return Math.max(0, pop);
    },

    getCountyBaseTurnoutRate: function (county) {
        var base = county && county.turnoutBase;
        if (typeof base === 'number' && isFinite(base)) {
            return Math.max(0, Math.min(1, base));
        }
        return this.getDefaultCountyTurnoutRate(county);
    },

    getDefaultCountyTurnoutRate: function (county) {
        if (typeof Counties !== 'undefined' && typeof Counties.DEFAULT_BASE_TURNOUT_RATE === 'number') {
            return Counties.DEFAULT_BASE_TURNOUT_RATE;
        }
        return 0.60;
    },

    getPartyTurnoutBaselineMultipliers: function () {
        var third = (typeof Counties !== 'undefined' && typeof Counties.DEFAULT_THIRD_PARTY_TURNOUT === 'number')
            ? Counties.DEFAULT_THIRD_PARTY_TURNOUT : 0.7;
        return { D: 1, R: 1, G: third, L: third, PSL: third, I: third };
    },

    getCountyPartyTurnoutMultiplier: function (county) {
        if (typeof Counties === 'undefined' || typeof Counties.getPartyTurnoutMultipliers !== 'function') {
            if (county && county.turnout) {
                var playerTurnout = (typeof county.turnout.player === 'number' && isFinite(county.turnout.player)) ? county.turnout.player : 1.0;
                var demOpponentTurnout = (typeof county.turnout.demOpponent === 'number' && isFinite(county.turnout.demOpponent)) ? county.turnout.demOpponent : 1.0;
                var repOpponentTurnout = (typeof county.turnout.repOpponent === 'number' && isFinite(county.turnout.repOpponent)) ? county.turnout.repOpponent : 1.0;
                var thirdPartyTurnout = (typeof county.turnout.thirdParty === 'number' && isFinite(county.turnout.thirdParty)) ? county.turnout.thirdParty : 1.0;
                return Math.max(0.5, Math.min(1.5, Math.max(playerTurnout, demOpponentTurnout, repOpponentTurnout, thirdPartyTurnout)));
            }
            return 1.0;
        }

        var multipliers = Counties.getPartyTurnoutMultipliers(county);
        var baseline = this.getPartyTurnoutBaselineMultipliers();
        var support = { D: 50, R: 50, G: 0, L: 0, PSL: 0, I: 0 };
        if (county && county.v) {
            support = {
                D: county.v.D || 0,
                R: county.v.R || 0,
                G: county.v.G || 0,
                L: county.v.L || 0,
                PSL: county.v.PSL || 0,
                I: county.v.I || 0
            };
        }
        if (typeof Counties.normalizeVoteShareMap === 'function') {
            support = Counties.normalizeVoteShareMap(support);
        }

        var weightedCurrent = 0;
        var weightedBaseline = 0;
        for (var party in support) {
            var share = support[party] || 0;
            weightedCurrent += share * (multipliers[party] || 1);
            weightedBaseline += share * (baseline[party] || 1);
        }
        var ratio = weightedBaseline > 0 ? (weightedCurrent / weightedBaseline) : 1;
        return Math.max(0.5, Math.min(1.5, ratio));
    },

    getCountyInterestGroupTurnoutMultiplier: function (county, partyFilter) {
        if (typeof Counties === 'undefined' || typeof Counties.getCountyDemographicWeights !== 'function') {
            return 1;
        }
        var groupWeights = Counties.getCountyDemographicWeights(county);
        if (!groupWeights || !groupWeights.length) return 1;
        var activeCandidates = (typeof _buildActiveCandidatesList === 'function') ? _buildActiveCandidatesList() : [];
        var candidateById = (typeof _buildCandidateByIdMap === 'function') ? _buildCandidateByIdMap() : {};
        var totalShare = 0;
        var weightedRatio = 0;
        for (var i = 0; i < groupWeights.length; i++) {
            var group = groupWeights[i];
            var groupId = group.id;
            var share = group.share || 0;
            if (share <= 0) continue;
            var baseline = (typeof BASE_TURNOUT_RATES !== 'undefined' && BASE_TURNOUT_RATES[groupId] !== undefined)
                ? BASE_TURNOUT_RATES[groupId]
                : DEFAULT_INTEREST_GROUP_TURNOUT_RATE;
            var current = (gameData.interestGroupTurnout && gameData.interestGroupTurnout[groupId] !== undefined)
                ? gameData.interestGroupTurnout[groupId]
                : baseline;
            var turnoutShift = 0;
            for (var c = 0; c < activeCandidates.length; c++) {
                if (partyFilter && activeCandidates[c].voteKey !== partyFilter) continue;
                var candidate = candidateById[activeCandidates[c].id];
                if (!candidate || typeof _getCandidateGroupEffectValue !== 'function') continue;
                turnoutShift += _getCandidateGroupEffectValue(candidate, groupId, 'turnout');
            }
            current = Math.max(0, Math.min(1, current + (turnoutShift / 100)));
            if (!baseline || !isFinite(baseline)) continue;
            var ratio = current / baseline;
            totalShare += share;
            weightedRatio += share * ratio;
        }
        if (totalShare <= 0) return 1;
        var avgRatio = weightedRatio / totalShare;
        return Math.max(0.5, Math.min(1.5, avgRatio));
    },

    getCountyTurnoutRate: function (county) {
        var baseTurnout = this.getCountyBaseTurnoutRate(county);
        var partyMultiplier = this.getCountyPartyTurnoutMultiplier(county);
        var groupMultiplier = this.getCountyInterestGroupTurnoutMultiplier(county);

        var turnoutRate = baseTurnout * partyMultiplier * groupMultiplier;

        // Add Ground Ops & Digital bonuses
        if (county && county.s) {
            var state = gameData.states[county.s];
            if (typeof GroundOps !== 'undefined') {
                turnoutRate += GroundOps.getPassiveOfficeBonus(county.s, county) * ((county.v || {})[gameData.selectedParty] || 0) / 100;
                turnoutRate += GroundOps.getGOTVLift(county.s);
            }
            if (state && state.digitalTurnoutBonus) {
                turnoutRate += state.digitalTurnoutBonus;
            }
        }

        return Math.max(0, Math.min(1, turnoutRate));
    },

    getCountyTurnoutRateForParty: function (county, partyKey) {
        var baseTurnout = this.getCountyBaseTurnoutRate(county);
        var groupMultiplier = this.getCountyInterestGroupTurnoutMultiplier(county, partyKey);
        var turnoutRate = baseTurnout * groupMultiplier;

        if (typeof Counties !== 'undefined' && typeof Counties.getPartyTurnoutMultipliers === 'function') {
            var multipliers = Counties.getPartyTurnoutMultipliers(county);
            var baseline = this.getPartyTurnoutBaselineMultipliers();
            var target = (multipliers && multipliers[partyKey] !== undefined) ? multipliers[partyKey] : 1;
            var base = (baseline && baseline[partyKey] !== undefined) ? baseline[partyKey] : 1;
            var ratio = base ? (target / base) : target;
            turnoutRate = baseTurnout * ratio * groupMultiplier;
        }

        // Add Ground Ops & Digital bonuses (apply universally to state base turnout)
        if (county && county.s) {
            var state = gameData.states[county.s];
            if (typeof GroundOps !== 'undefined') {
                if (partyKey === gameData.selectedParty) turnoutRate += GroundOps.getPassiveOfficeBonus(county.s, county);
                turnoutRate += GroundOps.getGOTVLift(county.s);
            }
            if (state && state.digitalTurnoutBonus) {
                turnoutRate += state.digitalTurnoutBonus;
            }
        }

        return Math.max(0, Math.min(1, turnoutRate));
    },

    getCountyVoterPool: function (county, reportingFactor, decidedMultiplier, errorFactor) {
        var registeredVoters = this.getCountyRegisteredVoters(county);
        var turnoutRate = this.getCountyTurnoutRate(county);
        // The calibrated turnout rate uses the full registered roll, including
        // inactive records, so no second inactive-voter reduction belongs here.
        var totalVoters = registeredVoters * turnoutRate;

        // Apply additional modifiers
        var effectivePool = totalVoters * (decidedMultiplier === undefined ? 1 : decidedMultiplier) * (reportingFactor === undefined ? 1 : reportingFactor) * (errorFactor === undefined ? 1 : errorFactor);

        // Cap at total registered voters
        var totalRegistered = registeredVoters;
        var cap = totalRegistered * Math.max(0, Math.min(1, reportingFactor === undefined ? 1 : reportingFactor));
        if (cap > 0) {
            effectivePool = Math.min(effectivePool, cap);
        }
        return Math.max(0, effectivePool);
    },

    calculateCountyReportedVotes: function (county, reportingFactor, decidedMultiplier, errorFactor) {
        if (typeof Counties === 'undefined' || !Counties.calculateCountyVoteTotals) {
            return { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 };
        }

        var totals = Counties.calculateCountyVoteTotals(county, {
            reportingFactor: reportingFactor,
            decidedMultiplier: decidedMultiplier,
            errorFactor: errorFactor
        });

        var reported = {
            D: Math.floor(totals.D || 0),
            R: Math.floor(totals.R || 0),
            G: Math.floor(totals.G || 0),
            L: Math.floor(totals.L || 0),
            PSL: Math.floor(totals.PSL || 0),
            I: Math.floor(totals.I || 0)
        };
        return reported;
    },

    aggregateCountyVotes: function (stateCode) {
        // Aggregate all county votes for a state to get state totals
        var state = gameData.states[stateCode];
        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips) return;

        var totalDem = 0;
        var totalRep = 0;
        var totalG = 0;
        var totalL = 0;
        var totalPSL = 0;
        var totalI = 0;
        var totalReportedPct = 0;
        var countyCount = 0;
        var totalReportedVotes = 0;

        var allCountiesDone = true;
        var list = (this.countiesByState && this.countiesByState[stateCode]) || null;
        if (list) {
            for (var i = 0; i < list.length; i++) {
                var county = list[i];
                var crv = county.reportedVotes;
                var crvD = crv.D || 0;
                var crvR = crv.R || 0;
                var crvG = crv.G || 0;
                var crvL = crv.L || 0;
                var crvPSL = crv.PSL || 0;
                var crvI = crv.I || 0;
                totalDem += crvD;
                totalRep += crvR;
                totalG += crvG;
                totalL += crvL;
                totalPSL += crvPSL;
                totalI += crvI;
                totalReportedPct += county.reportedPct || 0;
                if ((county.reportedPct || 0) < 100) {
                    allCountiesDone = false;
                }
                totalReportedVotes += crvD + crvR + crvG + crvL + crvPSL + crvI;
                countyCount++;
            }
        } else {
            for (var fips in Counties.countyData) {
                var paddedFips = fips.padStart(5, '0');
                if (paddedFips.substring(0, 2) === stateFips) {
                    var county = Counties.countyData[fips];
                    totalDem += county.reportedVotes.D || 0;
                    totalRep += county.reportedVotes.R || 0;
                    totalG += county.reportedVotes.G || 0;
                    totalL += county.reportedVotes.L || 0;
                    totalPSL += county.reportedVotes.PSL || 0;
                    totalI += county.reportedVotes.I || 0;
                    totalReportedPct += county.reportedPct || 0;
                    if ((county.reportedPct || 0) < 100) {
                        allCountiesDone = false;
                    }
                    totalReportedVotes += (county.reportedVotes.D || 0) + (county.reportedVotes.R || 0) + (county.reportedVotes.G || 0) +
                        (county.reportedVotes.L || 0) + (county.reportedVotes.PSL || 0) + (county.reportedVotes.I || 0);
                    countyCount++;
                }
            }
        }

        state.reportedVotes.D = totalDem;
        state.reportedVotes.R = totalRep;
        state.reportedVotes.G = totalG;
        state.reportedVotes.L = totalL;
        state.reportedVotes.PSL = totalPSL;
        state.reportedVotes.I = totalI;

        if (allCountiesDone) {
            state.reportedPct = 100;
            state.expectedVotes = totalReportedVotes; // Sync to fix minor rounding errors
        } else if (state.expectedVotes && state.expectedVotes > 0) {
            state.reportedPct = Math.min(100, (totalReportedVotes / state.expectedVotes) * 100);
        } else {
            // State reporting percentage is average of county reporting percentages
            state.reportedPct = countyCount > 0 ? totalReportedPct / countyCount : 0;
        }
    },

    updateNationalPopularVote: function () {
        var totals = { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 };
        for (var stateCode in gameData.states) {
            var s = gameData.states[stateCode];
            if (!s || !s.reportedVotes) continue;
            totals.D += s.reportedVotes.D || 0;
            totals.R += s.reportedVotes.R || 0;
            totals.G += s.reportedVotes.G || 0;
            totals.L += s.reportedVotes.L || 0;
            totals.PSL += s.reportedVotes.PSL || 0;
            totals.I += s.reportedVotes.I || 0;
        }
        this.nationalPopularVotes = totals;
        this.totalReportedVotes = totals.D + totals.R + totals.G + totals.L + totals.PSL + totals.I;
    },

    updateNationalPopularVoteDisplay: function () {
        var ticker = document.getElementById('national-popular-vote-ticker');
        var rowsContainer = document.getElementById('national-popular-vote-rows');
        if (!ticker || !rowsContainer) return;

        var totalVotes = this.totalReportedVotes || 0;
        var rows = [
            { party: 'D', name: gameData.demTicket && gameData.demTicket.pres ? gameData.demTicket.pres.name.toUpperCase() : 'DEMOCRAT', color: PARTIES.D.color, votes: this.nationalPopularVotes.D || 0 },
            { party: 'R', name: gameData.repTicket && gameData.repTicket.pres ? gameData.repTicket.pres.name.toUpperCase() : 'REPUBLICAN', color: PARTIES.R.color, votes: this.nationalPopularVotes.R || 0 }
        ];

        if (gameData.thirdPartiesEnabled) {
            rows.push({ party: 'I', name: 'INDEPENDENT', color: PARTIES.I.color, votes: this.nationalPopularVotes.I || 0 });
            rows.push({ party: 'G', name: 'GREEN', color: PARTIES.G.color, votes: this.nationalPopularVotes.G || 0 });
            rows.push({ party: 'L', name: 'LIBERTARIAN', color: PARTIES.L.color, votes: this.nationalPopularVotes.L || 0 });
            rows.push({ party: 'PSL', name: 'PSL', color: PARTIES.PSL.color, votes: this.nationalPopularVotes.PSL || 0 });
        }

        rows.sort(function (a, b) { return b.votes - a.votes; });
        var html = '';
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            var pct = totalVotes > 0 ? ((row.votes / totalVotes) * 100).toFixed(1) : '0.0';
            if (!gameData.thirdPartiesEnabled && row.party !== 'D' && row.party !== 'R') continue;
            var leaderClass = i === 0 ? ' npv-row-leading' : '';
            html += '<div class=\"national-popular-vote-row' + leaderClass + '\">' +
                '<span class=\"npv-name\" style=\"color:' + row.color + '\">' + row.name + '</span>' +
                '<span class=\"npv-votes\">' + row.votes.toLocaleString() + '</span>' +
                '<span class=\"npv-percent\">' + pct + '%</span>' +
                '</div>';
        }

        rowsContainer.innerHTML = html;
        var totalLabel = document.getElementById('national-popular-vote-total');
        if (totalLabel) {
            totalLabel.textContent = 'TOTAL REPORTED: ' + totalVotes.toLocaleString();
        }
    },

    getVoteLeaderData: function (votes) {
        var sourceVotes = votes || {};
        var parties = ['D', 'R'];
        if (gameData.thirdPartiesEnabled) {
            parties.push('G', 'L', 'PSL', 'I');
        }
        var ordered = [];
        var totalVotes = 0;
        for (var i = 0; i < parties.length; i++) {
            var party = parties[i];
            var count = sourceVotes[party] || 0;
            ordered.push({ party: party, count: count });
            totalVotes += count;
        }
        ordered.sort(function (a, b) { return b.count - a.count; });
        var leader = ordered[0] || { party: 'D', count: 0 };
        var runnerUp = ordered[1] || { party: 'R', count: 0 };
        var marginPct = totalVotes > 0 ? ((leader.count - runnerUp.count) / totalVotes) * 100 : 0;
        return {
            leader: leader.party,
            runnerUp: runnerUp.party,
            marginPct: marginPct,
            totalVotes: totalVotes
        };
    },

    // Determine which party won a state based on reported votes (plurality)
    getStateWinner: function (state) {
        var leaderData = this.getVoteLeaderData(state ? state.reportedVotes : null);
        return leaderData.leader;
    },

    getStatePollCloseTime: function (stateCode) {
        if (this.statePollCloseTimes && this.statePollCloseTimes[stateCode] !== undefined) {
            return this.statePollCloseTimes[stateCode];
        }
        if (typeof Counties === 'undefined' || !Counties.countyData) return null;
        var list = (this.countiesByState && this.countiesByState[stateCode]) || null;
        var closeTime = null;
        if (list) {
            for (var i = 0; i < list.length; i++) {
                var c = list[i];
                if (!isFinite(Number(c.pollCloseTime))) continue;
                closeTime = closeTime === null ? Number(c.pollCloseTime) : Math.max(closeTime, Number(c.pollCloseTime));
            }
        } else {
            for (var fips in Counties.countyData) {
                var county = Counties.countyData[fips];
                var code = county._stateCode || county.s || this.getStateCodeFromFips(String(fips).padStart(5, '0').substring(0, 2));
                if (code !== stateCode || !isFinite(Number(county.pollCloseTime))) continue;
                closeTime = closeTime === null ? Number(county.pollCloseTime) : Math.max(closeTime, Number(county.pollCloseTime));
            }
        }
        if (this.statePollCloseTimes) this.statePollCloseTimes[stateCode] = closeTime;
        return closeTime;
    },

    tryCallSafeStateAtPollClose: function (stateCode, state) {
        if (!state || state.called || (state.reportedPct || 0) > 0) return false;
        // District-allocation states need reported county data before the EV split is known.
        if (typeof SPLIT_ELECTORAL_RULES !== 'undefined' && SPLIT_ELECTORAL_RULES[stateCode]) return false;

        var closeTime = this.getStatePollCloseTime(stateCode);
        if (closeTime === null || this.time < closeTime) return false;

        var stateMargin = Number(state.margin);
        if (!isFinite(stateMargin)) stateMargin = Number(STATES[stateCode] && STATES[stateCode].lean);
        if (!isFinite(stateMargin)) return false;

        var frozen = gameData.frozenStateMargins && gameData.frozenStateMargins[stateCode];
        var pollMargin = frozen && isFinite(Number(frozen.margin)) ? Number(frozen.margin) : null;
        var forecastMargin = stateMargin;
        if (pollMargin !== null) {
            // A large disagreement means the race is too uncertain for an at-close call.
            if (Math.abs(stateMargin) >= 4 && Math.abs(pollMargin) >= 4 && stateMargin * pollMargin < 0) return false;
            forecastMargin = pollMargin * 0.65 + stateMargin * 0.35;
        }

        var predictedParty = forecastMargin >= 0 ? 'D' : 'R';
        var predictedLead = Math.abs(forecastMargin);
        var minimumLead = pollMargin === null ? 16 : 13;
        if (predictedLead < minimumLead) return false;

        // Do not make a major-party projection if the frozen poll average has a
        // third-party candidate leading or within a close margin of the leader.
        var snapshot = gameData.frozenPollSnapshot && gameData.frozenPollSnapshot[stateCode];
        if (snapshot) {
            var shares = [];
            ['D', 'R', 'G', 'L', 'I', 'PSL'].forEach(function (party) {
                var value = Number(snapshot[party]) || 0;
                if (value > 0) shares.push({ party: party, value: value });
            });
            shares.sort(function (a, b) { return b.value - a.value; });
            if (shares.length && (shares[0].party !== predictedParty || shares[0].value - (shares[1] ? shares[1].value : 0) < 10)) return false;
        }

        state.called = true;
        state.calledFor = predictedParty;
        state.callSource = 'polls-close-forecast';
        this.stateCallAllocations[stateCode] = { D: predictedParty === 'D' ? state.ev : 0, R: predictedParty === 'R' ? state.ev : 0, G: 0, L: 0, I: 0, PSL: 0 };
        var marginLabel = predictedParty + '+' + predictedLead.toFixed(1);
        this.addFeedItem(state.name + ' projected for ' + this.getPartyLabel(predictedParty) + ' at poll close (' + marginLabel + ' forecast; no votes reported)');
        this.addRaceCall(stateCode, predictedParty);
        return true;
    },

    // Recalculate electoral votes dynamically from all called states (prevents desync/duplicate counting)
    recalculateElectoralVotes: function () {
        var dem = 0, rep = 0, third = 0;
        for (var code in gameData.states) {
            var s = gameData.states[code];
            if (!s || !s.called) continue;
            var alloc = this.stateCallAllocations[code];
            if (alloc) {
                dem += alloc.D || 0;
                rep += alloc.R || 0;
                third += (alloc.G || 0) + (alloc.L || 0) + (alloc.PSL || 0) + (alloc.I || 0);
            } else if (s.calledFor === 'D') {
                dem += s.ev;
            } else if (s.calledFor === 'R') {
                rep += s.ev;
            } else if (s.calledFor) {
                third += s.ev;
            }
        }
        this.demEV = dem;
        this.repEV = rep;
        this.thirdPartyEV = third;
    },

    // Award electoral votes to the winning party or split-state allocation
    awardEV: function (state, allocation) {
        this.recalculateElectoralVotes();
    },

    // Probabilistic interest-group-based vote share adjustment for a county
    // Models voters as sims assigned to interest groups affecting vote probability
    applyInterestGroupAdjustments: function (county) {
        // Start with base county vote shares
        var base = {
            D: county.v.D || 0,
            R: county.v.R || 0,
            G: county.v.G || 0,
            L: county.v.L || 0,
            PSL: county.v.PSL || 0,
            I: county.v.I || 0
        };

        if (!gameData.thirdPartiesEnabled) {
            // When third parties off, collapse all 3rd party votes into D/R proportionally
            var majorTotal = base.D + base.R;
            if (majorTotal > 0) {
                var thirdTotal = base.G + base.L + base.PSL + base.I;
                var dRatio = base.D / majorTotal;
                base.D += thirdTotal * dRatio;
                base.R += thirdTotal * (1 - dRatio);
            }
            base.G = 0; base.L = 0; base.PSL = 0; base.I = 0;
            return base;
        }

        // Apply interest group support modifiers to shift vote shares
        if (!gameData.interestGroupSupport || Object.keys(gameData.interestGroupSupport).length === 0) {
            return base;
        }

        // Map party to candidate IDs for support lookup
        var candForParty = {};
        if (gameData.candidate) candForParty[gameData.selectedParty] = gameData.candidate.id;
        if (gameData.demTicket && gameData.demTicket.pres) candForParty['D'] = gameData.demTicket.pres.id;
        if (gameData.repTicket && gameData.repTicket.pres) candForParty['R'] = gameData.repTicket.pres.id;
        if (gameData.thirdTickets) {
            var tpCodes = ['PSL', 'G', 'L', 'I'];
            for (var ti = 0; ti < tpCodes.length; ti++) {
                if (gameData.thirdTickets[tpCodes[ti]] && gameData.thirdTickets[tpCodes[ti]].pres) {
                    candForParty[tpCodes[ti]] = gameData.thirdTickets[tpCodes[ti]].pres.id;
                }
            }
        }

        // Calculate weighted support deltas from interest groups
        // Each interest group has a county-specific weight (approx uniform here)
        var groupCount = 0;
        var deltas = { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 };
        var parties = ['D', 'R', 'G', 'L', 'PSL', 'I'];

        for (var groupId in gameData.interestGroupSupport) {
            var groupSupport = gameData.interestGroupSupport[groupId];
            for (var pi = 0; pi < parties.length; pi++) {
                var p = parties[pi];
                var candId = candForParty[p];
                if (candId && groupSupport[candId] !== undefined) {
                    // Baseline for each party derived from group lean
                    var expectedShare = groupSupport[candId];
                    // Scale delta: weight = 0.3% shift per 10% over-index in group support
                    var delta = (expectedShare - 50) * 0.003;
                    deltas[p] += delta;
                }
            }
            groupCount++;
        }

        if (groupCount > 0) {
            // Apply averaged deltas, clamped to avoid negatives
            var totalVS = base.D + base.R + base.G + base.L + base.PSL + base.I;
            if (totalVS > 0) {
                for (var pj = 0; pj < parties.length; pj++) {
                    var pp = parties[pj];
                    var rawAdj = base[pp] + (deltas[pp] / groupCount) * totalVS;
                    base[pp] = Math.max(0, rawAdj);
                }
                // Renormalize to original total
                var newTotal = 0;
                for (var pk = 0; pk < parties.length; pk++) newTotal += base[parties[pk]];
                if (newTotal > 0) {
                    for (var pl = 0; pl < parties.length; pl++) {
                        base[parties[pl]] = (base[parties[pl]] / newTotal) * totalVS;
                    }
                }
            }
        }

        return base;
    },

    // Get display label for a party code
    getPartyLabel: function (partyCode) {
        var labels = { D: 'Democrats', R: 'Republicans', G: 'Green Party', L: 'Libertarian Party', PSL: 'Party for Socialism and Liberation', I: 'Independent' };
        return labels[partyCode] || partyCode;
    },

    // Get color for a party code
    getPartyColor: function (partyCode) {
        if (PARTIES[partyCode]) return PARTIES[partyCode].color;
        return '#888888';
    },

    getStateCodeFromFips: function (stateFips) {
        if (!this._fipsMap) {
            this._fipsMap = {};
            if (typeof STATES !== 'undefined') {
                for (var code in STATES) {
                    if (STATES[code] && STATES[code].fips) this._fipsMap[STATES[code].fips] = code;
                }
            }
        }
        return this._fipsMap[stateFips] || null;
    },

    getCountyPollCloseTime: function (fips, stateCode) {
        var paddedFips = (fips ? String(fips) : '').padStart(5, '0');
        if (typeof COUNTY_POLL_CLOSE_OVERRIDES !== 'undefined' && COUNTY_POLL_CLOSE_OVERRIDES[paddedFips] !== undefined) {
            return COUNTY_POLL_CLOSE_OVERRIDES[paddedFips];
        }
        return POLL_CLOSE_TIMES[stateCode] !== undefined ? POLL_CLOSE_TIMES[stateCode] : 20;
    },

    getReportingProfile: function (county) {
        var pop = county && county.p ? county.p : 0;
        var countyType = county && county.t ? county.t : '';
        if (pop >= 1000000 || countyType === 'Highly Urban') {
            return { type: 'large-urban', minPct: 20, maxPct: 35, minGap: 0.35, maxGap: 0.7 };
        }
        if (pop >= 100000 || countyType === 'Urban/Dense Suburban' || countyType === 'Suburban/Mixed') {
            return { type: 'medium', minPct: 10, maxPct: 15, minGap: 0.2, maxGap: 0.45 };
        }
        return { type: 'small-rural', minPct: 3, maxPct: 7, minGap: 0.12, maxGap: 0.3 };
    },

    buildCountyReportingSchedule: function (county, pollCloseTime, cfips) {
        var profile = county.reportingProfile || this.getReportingProfile(county);

        // Clone profile so we don't modify the shared reference
        var countyProfile = {
            minPct: profile.minPct, maxPct: profile.maxPct,
            minGap: profile.minGap, maxGap: profile.maxGap
        };

        var stateCode = null;
        if (typeof Counties !== 'undefined' && Counties.getStateCodeFromFips) {
            stateCode = Counties.getStateCodeFromFips(cfips.substring(0, 2));
        }
        var cName = (county.n || "").toLowerCase();

        // 1. Multi-Day Postmark States
        var isMultiDay = ['AK', 'CA', 'NV', 'OR', 'UT', 'WA', 'MS'].includes(stateCode);
        // 2. Late-Early Drop Box
        var isLateEarly = ['AZ', 'CO', 'HI'].includes(stateCode);
        // 3. Pre-Processing Delays
        var isPreProcess = ['ME', 'MD', 'MA', 'NJ', 'NY'].includes(stateCode);
        // 4. Central Count Overnight
        var isCentralCount = ['CT', 'IL', 'KS', 'MI', 'MN', 'MT', 'NE', 'NM', 'PA', 'RI', 'VT', 'WI'].includes(stateCode);
        // 5. Same-Night Sprinters
        var isSprinter = ['AL', 'AR', 'DE', 'FL', 'GA', 'ID', 'IN', 'IA', 'KY', 'LA', 'MO', 'NH', 'NC', 'ND', 'OH', 'OK', 'SC', 'SD', 'TN', 'TX', 'VA', 'WV', 'WY'].includes(stateCode);

        // Apply carefully calculated delays ensuring minPct < maxPct always
        if (isMultiDay) {
            countyProfile.minPct = 4; countyProfile.maxPct = 8;
            countyProfile.minGap = 0.6; countyProfile.maxGap = 0.8;

            if (cName.includes('angeles') || cName.includes('orange') || cName.includes('fresno') || cName.includes('clark') || cName.includes('multnomah') || cName.includes('salt lake') || cName.includes('king') || cName.includes('pierce') || cName.includes('hinds') || cName.includes('bethel') || cName.includes('nome')) {
                countyProfile.minPct = 3; countyProfile.maxPct = 5;
                countyProfile.minGap = 0.45; countyProfile.maxGap = 0.65;
            } else if (cName.includes('douglas') || cName.includes('elko') || cName.includes('malheur') || cName.includes('lake') || cName.includes('iron') || cName.includes('washington')) {
                countyProfile.minPct = 10; countyProfile.maxPct = 15;
                countyProfile.minGap = 0.7; countyProfile.maxGap = 1.0;
            }
        } else if (isLateEarly) {
            countyProfile.minPct = 6; countyProfile.maxPct = 10;
            countyProfile.minGap = 0.6; countyProfile.maxGap = 1.0;

            if (cName.includes('maricopa') || cName.includes('pima') || cName.includes('denver') || cName.includes('boulder') || cName.includes('honolulu')) {
                countyProfile.minPct = 4; countyProfile.maxPct = 8;
                countyProfile.minGap = 0.6; countyProfile.maxGap = 0.8;
            } else if (cName.includes('yavapai') || cName.includes('graham') || (stateCode === 'CO' && cName.includes('douglas')) || cName.includes('el paso') || cName.includes('maui') || cName.includes('kauai')) {
                countyProfile.minPct = 15; countyProfile.maxPct = 25;
                countyProfile.minGap = 0.8; countyProfile.maxGap = 1.2;
            }
        } else if (isPreProcess) {
            countyProfile.minPct = 10; countyProfile.maxPct = 15;
            countyProfile.minGap = 0.8; countyProfile.maxGap = 1.2;

            if (cName.includes('portland') || cName.includes('montgomery') || cName.includes('prince george') || cName.includes('boston') || cName.includes('worcester') || cName.includes('essex') || cName.includes('hudson') || cName.includes('queens') || cName.includes('brooklyn') || cName.includes('suffolk') || cName.includes('kings')) {
                countyProfile.minPct = 6; countyProfile.maxPct = 10;
                countyProfile.minGap = 0.6; countyProfile.maxGap = 1.0;
            } else if (cName.includes('washington') || cName.includes('allegany') || cName.includes('ocean') || cName.includes('monmouth')) {
                countyProfile.minPct = 20; countyProfile.maxPct = 30;
                countyProfile.minGap = 0.8; countyProfile.maxGap = 1.2;
            }
        } else if (isCentralCount) {
            countyProfile.minPct = 15; countyProfile.maxPct = 25;
            countyProfile.minGap = 1.0; countyProfile.maxGap = 1.4;

            if (cName.includes('hartford') || cName.includes('cook') || cName.includes('johnson') || cName.includes('wayne') || cName.includes('hennepin') || cName.includes('missoula') || (stateCode === 'NE' && cName.includes('douglas')) || cName.includes('bernalillo') || cName.includes('philadelphia') || cName.includes('bucks') || cName.includes('providence') || cName.includes('chittenden') || cName.includes('milwaukee')) {
                countyProfile.minPct = 30; countyProfile.maxPct = 40;
                countyProfile.minGap = 2.5; countyProfile.maxGap = 3.5;
            } else if (cName.includes('ottawa') || cName.includes('allegheny') || cName.includes('waukesha')) {
                countyProfile.minPct = 30; countyProfile.maxPct = 50;
                countyProfile.minGap = 1.0; countyProfile.maxGap = 1.4;
            }
        } else if (isSprinter) {
            countyProfile.minPct = 35; countyProfile.maxPct = 55;
            countyProfile.minGap = 0.9; countyProfile.maxGap = 1.3;

            if (cName.includes('jefferson') || cName.includes('miami-dade') || cName.includes('fulton') || cName.includes('marion') || cName.includes('wake') || cName.includes('harris') || cName.includes('fairfax') || cName.includes('dallas') || cName.includes('bexar') || cName.includes('pulaski') || cName.includes('new castle') || cName.includes('ada') || cName.includes('lake') || cName.includes('polk') || cName.includes('fayette') || cName.includes('orleans') || cName.includes('east baton rouge') || cName.includes('st. louis') || cName.includes('jackson') || cName.includes('manchester') || cName.includes('nashua') || cName.includes('cass') || cName.includes('cuyahoga') || cName.includes('franklin') || cName.includes('oklahoma') || cName.includes('tulsa') || cName.includes('richland') || cName.includes('charleston') || cName.includes('minnehaha') || cName.includes('shelby') || cName.includes('davidson') || cName.includes('prince william') || cName.includes('kanawha') || cName.includes('laramie')) {
                countyProfile.minPct = 15; countyProfile.maxPct = 25;
                countyProfile.minGap = 0.8; countyProfile.maxGap = 1.2;
            } else if (stateCode === 'FL') {
                countyProfile.minPct = 60; countyProfile.maxPct = 80;
                countyProfile.minGap = 0.8; countyProfile.maxGap = 1.2;
            }
        }

        var schedule = [];
        var totalPct = 0;
        var t = pollCloseTime;

        while (totalPct < 100) {
            var remaining = 100 - totalPct;
            var pct = countyProfile.minPct + Math.random() * (countyProfile.maxPct - countyProfile.minPct);
            if (remaining <= countyProfile.maxPct + 2) {
                pct = remaining;
            } else {
                pct = Math.min(remaining, Math.max(1, pct + (Math.random() * 6 - 3)));
            }
            totalPct += pct;
            t += countyProfile.minGap + Math.random() * (countyProfile.maxGap - countyProfile.minGap);
            schedule.push({ time: t, pct: pct });
        }
        return schedule;
    },

    getCountyExpectedVotes: function (county) {
        if (typeof Counties !== 'undefined' && Counties.getCountyVotesForAllocation) {
            var totals = Counties.getCountyVotesForAllocation(county, false);
            return (totals.D || 0) + (totals.R || 0) + (totals.G || 0) + (totals.L || 0) + (totals.PSL || 0) + (totals.I || 0);
        }
        var reg = this.getCountyRegisteredVoters(county);
        var turnoutRate = this.getCountyTurnoutRate(county);
        return Math.max(0, reg * turnoutRate);
    },

    pulseState: function (stateCode) {
        var path = document.querySelector('#election-map-svg #' + stateCode);
        if (!path) return;
        path.classList.add('state-pulse');
        setTimeout(function () {
            path.classList.remove('state-pulse');
        }, 1600);
    },

    canCallStateMathematically: function (stateCode, state) {
        var votes = state.reportedVotes || {};
        var parties = ['D', 'R', 'G', 'L', 'PSL', 'I'];
        var ordered = [];
        var totalReported = 0;
        for (var i = 0; i < parties.length; i++) {
            var p = parties[i];
            var count = votes[p] || 0;
            totalReported += count;
            ordered.push({ party: p, count: count });
        }
        ordered.sort(function (a, b) { return b.count - a.count; });
        var leader = ordered[0] || { party: 'D', count: 0 };
        var runnerUp = ordered[1] || { party: 'R', count: 0 };

        var expectedVotes = state.expectedVotes || totalReported;
        var remainingVotes = Math.max(0, expectedVotes - totalReported);
        var remainingPct = expectedVotes > 0 ? (remainingVotes / expectedVotes) * 100 : 0;

        // Strict mathematical lock: Leader leads by more than total remaining uncounted votes in the entire state
        var mathematicalLock = leader.count > (runnerUp.count + remainingVotes);
        var fullyReported = (state.reportedPct >= 99.5) || (remainingVotes <= 0 && totalReported > 0);

        var canCall = false;
        if (mathematicalLock) {
            canCall = true;
        } else if (fullyReported && leader.count > runnerUp.count) {
            canCall = true;
        }

        var allocationResult = null;
        if (typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation) {
            allocationResult = Counties.calculateStateElectoralAllocation(stateCode, { useReportedVotes: true });
        }
        var calledFor = allocationResult && allocationResult.calledFor ? allocationResult.calledFor : leader.party;
        var callMessage = this.formatSplitCallMessage(stateCode, calledFor, allocationResult);

        return {
            canCall: canCall,
            calledFor: calledFor,
            allocation: allocationResult ? allocationResult.allocation : null,
            message: callMessage,
            margin: expectedVotes > 0 ? (leader.count - runnerUp.count) / expectedVotes : 0,
            confidence: expectedVotes > 0 ? (leader.count - runnerUp.count) / expectedVotes : 0,
            mathematicalLock: mathematicalLock,
            fullyReported: fullyReported
        };
    },

    canCallCountyMathematically: function (county) {
        var votes = county && county.reportedVotes ? county.reportedVotes : {};
        var parties = ['D', 'R', 'G', 'L', 'PSL', 'I'];
        var ordered = [];
        var totalReported = 0;
        for (var i = 0; i < parties.length; i++) {
            var p = parties[i];
            var count = votes[p] || 0;
            totalReported += count;
            ordered.push({ party: p, count: count });
        }
        ordered.sort(function (a, b) { return b.count - a.count; });
        var leader = ordered[0] || { party: 'D', count: 0 };
        var runnerUp = ordered[1] || { party: 'R', count: 0 };

        var expectedVotes = county && county.expectedVotes ? county.expectedVotes : totalReported;
        var remainingVotes = Math.max(0, expectedVotes - totalReported);
        var remainingPct = expectedVotes > 0 ? (remainingVotes / expectedVotes) * 100 : 0;
        var mathematicalLock = leader.count > (runnerUp.count + remainingVotes);

        if (!mathematicalLock && county.reportedPct < 99.9) {
            return { canCall: false };
        }
        if (county.reportedPct < 99.9 && remainingPct > 30) {
            return { canCall: false };
        }

        return { canCall: true, calledFor: leader.party };
    },

    getCounty2024Winner: function (fips) {
        var fips5 = String(fips || '').padStart(5, '0');
        if (this.countyWinners2024 && this.countyWinners2024[fips5]) {
            return this.countyWinners2024[fips5] === 'T' ? null : this.countyWinners2024[fips5];
        }
        var margin = this.getHistoricalMargin(2024, fips5);
        if (margin === null || margin === undefined) return null;
        if (margin > 0) return 'D';
        if (margin < 0) return 'R';
        return null;
    },

    formatSplitCallMessage: function (stateCode, calledFor, allocationResult) {
        var state = gameData.states[stateCode];
        if (!state) return '';
        if (!allocationResult || !allocationResult.isSplitState) {
            return state.name + ' called for ' + this.getPartyLabel(calledFor) + ' (' + state.ev + ' EV)';
        }
        var alloc = allocationResult.allocation || {};
        var parts = [];
        if ((alloc.D || 0) > 0) parts.push('D+' + (alloc.D || 0));
        if ((alloc.R || 0) > 0) parts.push('R+' + (alloc.R || 0));
        if ((alloc.G || 0) > 0) parts.push('G+' + (alloc.G || 0));
        if ((alloc.L || 0) > 0) parts.push('L+' + (alloc.L || 0));
        if ((alloc.I || 0) > 0) parts.push('I+' + (alloc.I || 0));
        if ((alloc.PSL || 0) > 0) parts.push('PSL+' + (alloc.PSL || 0));
        return state.name + ' called for ' + this.getPartyLabel(calledFor) + ' (' + parts.join(', ') + ')';
    },

    updatePollClosingsNext: function () {
        var container = document.getElementById('polls-closing-next');
        if (!container || !Counties || !Counties.countyData) return;
        var now = this.time;

        if (!this.pollCloseSchedules || !this.pollCloseSchedules.length) {
            var buckets = {};
            var stateCloseTimes = {};
            for (var fips in Counties.countyData) {
                var cty = Counties.countyData[fips];
                var cTime = cty.pollCloseTime;
                if (cTime === undefined) continue;
                var bKey = cTime.toFixed(2);
                var stCode = cty._stateCode || cty.stateCode || cty.s;
                if (stCode) {
                    if (!stateCloseTimes[stCode]) stateCloseTimes[stCode] = {};
                    stateCloseTimes[stCode][bKey] = true;
                }
                if (!buckets[bKey]) buckets[bKey] = { time: cTime, states: {}, count: 0 };
                if (stCode) buckets[bKey].states[stCode] = true;
                buckets[bKey].count += 1;
            }
            var schedules = [];
            var sortedKeys = Object.keys(buckets).sort(function (a, b) { return parseFloat(a) - parseFloat(b); });
            for (var k = 0; k < sortedKeys.length; k++) {
                var keyStr = sortedKeys[k];
                var bucket = buckets[keyStr];
                var stateList = [];
                for (var st in bucket.states) {
                    var isSplit = Object.keys(stateCloseTimes[st] || {}).length > 1;
                    stateList.push(isSplit ? (st + ' (Split)') : st);
                }
                schedules.push({
                    time: bucket.time,
                    count: bucket.count,
                    stateListStr: stateList.join(', ')
                });
            }
            this.pollCloseSchedules = schedules;
        }

        var upcoming = [];
        for (var i = 0; i < this.pollCloseSchedules.length; i++) {
            if (this.pollCloseSchedules[i].time >= now) {
                upcoming.push(this.pollCloseSchedules[i]);
                if (upcoming.length === 3) break;
            }
        }
        if (!upcoming.length) {
            var emptyHtml = '<div class="next-close-empty">All polls closed</div>';
            if (this.lastNextCloseHtml !== emptyHtml) {
                container.innerHTML = emptyHtml;
                this.lastNextCloseHtml = emptyHtml;
            }
            return;
        }
        var html = '';
        for (var j = 0; j < upcoming.length; j++) {
            var item = upcoming[j];
            html += '<div class="next-close-row" style="display:flex;flex-direction:column;gap:2px;margin-bottom:8px;">';
            html += '<div style="display:flex;justify-content:space-between;"><span>' + Utils.formatTime(item.time) + ' ET</span><span>' + item.count + ' counties</span></div>';
            html += '<div style="font-size: 0.85em; color: #aaa;">' + item.stateListStr + '</div>';
            html += '</div>';
        }
        if (this.lastNextCloseHtml !== html) {
            container.innerHTML = html;
            this.lastNextCloseHtml = html;
        }
    },

    toggleThirdPartyTracker: function () {
        var panel = document.getElementById('third-party-tracker-panel');
        if (!panel) return;
        panel.classList.toggle('hidden');
        if (!panel.classList.contains('hidden')) {
            this.updateThirdPartyTracker();
        }
    },

    updateThirdPartyTracker: function () {
        var body = document.getElementById('third-party-tracker-body');
        if (!body) return;
        if (!gameData.thirdPartiesEnabled) {
            body.innerHTML = '<div class="next-close-empty">Third-party tracking is disabled.</div>';
            return;
        }

        var parties = ['G', 'L', 'I', 'PSL'];
        var rows = [];
        var total = this.totalReportedVotes || 0;
        for (var i = 0; i < parties.length; i++) {
            var p = parties[i];
            var v = this.nationalPopularVotes[p] || 0;
            rows.push({ party: p, votes: v, pct: total > 0 ? (v / total) * 100 : 0 });
        }
        rows.sort(function (a, b) { return b.votes - a.votes; });

        var html = '<div class="third-tracker-national">';
        for (var r = 0; r < rows.length; r++) {
            var row = rows[r];
            html += '<div class="third-tracker-row"><span style="color:' + this.getPartyColor(row.party) + '">' + this.getPartyLabel(row.party) +
                '</span><span>' + row.votes.toLocaleString() + ' (' + row.pct.toFixed(1) + '%)</span></div>';
        }
        html += '</div>';

        html += '<div class="third-tracker-state-title">Top third-party states</div>';
        var stateRows = [];
        for (var code in gameData.states) {
            var s = gameData.states[code];
            var stateThird = (s.reportedVotes.G || 0) + (s.reportedVotes.L || 0) + (s.reportedVotes.I || 0) + (s.reportedVotes.PSL || 0);
            var stateTotal = stateThird + (s.reportedVotes.D || 0) + (s.reportedVotes.R || 0);
            if (stateTotal <= 0) continue;
            stateRows.push({ code: code, share: (stateThird / stateTotal) * 100, votes: stateThird });
        }
        stateRows.sort(function (a, b) { return b.share - a.share; });
        for (var si = 0; si < Math.min(8, stateRows.length); si++) {
            var sr = stateRows[si];
            html += '<div class="third-tracker-row"><span>' + sr.code + '</span><span>' + sr.share.toFixed(1) + '% (' + sr.votes.toLocaleString() + ')</span></div>';
        }

        body.innerHTML = html;
    },

    flipPatternPrefix: {
        state: 'state',
        county: 'county'
    },

    injectFlipPatterns: function (svg, scope, options) {
        if (!svg) return;
        var prefix = (this.flipPatternPrefix && this.flipPatternPrefix[scope]) || scope || 'flip';
        var defs = svg.querySelector('defs');
        if (!defs) {
            defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
            svg.insertBefore(defs, svg.firstChild);
        }
        var flipColors = {
            D: { base: '#00AEF3', dark: '#00577a' },
            R: { base: '#E81B23', dark: '#830f14' },
            G: { base: '#198754', dark: '#0c4729' },
            L: { base: '#fd7e14', dark: '#884208' },
            I: { base: '#9B59B6', dark: '#4d2a5d' },
            PSL: { base: '#CC0000', dark: '#6b0000' }
        };
        var stripeWidth = (options && options.stripeWidth) || 5;
        var tileWidth = (options && options.tileWidth) || 10;
        var tileHeight = (options && options.tileHeight) || 10;
        for (var pCode in flipColors) {
            var fc = flipColors[pCode];
            var patternId = prefix + '-flip-pat-' + pCode;
            if (svg.querySelector('#' + patternId)) continue;
            var pat = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
            pat.setAttribute('id', patternId);
            pat.setAttribute('patternUnits', 'userSpaceOnUse');
            pat.setAttribute('width', tileWidth);
            pat.setAttribute('height', tileHeight);
            pat.setAttribute('patternTransform', 'rotate(45 0 0)');
            var bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            bg.setAttribute('width', tileWidth);
            bg.setAttribute('height', tileHeight);
            bg.setAttribute('fill', fc.base);
            var stripe = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            stripe.setAttribute('width', stripeWidth);
            stripe.setAttribute('height', tileHeight);
            stripe.setAttribute('fill', fc.dark);
            pat.appendChild(bg);
            pat.appendChild(stripe);
            defs.appendChild(pat);
        }
    },

    getFlipPatternFill: function (scope, party) {
        if (!party) return null;
        var prefix = (this.flipPatternPrefix && this.flipPatternPrefix[scope]) || scope || 'flip';
        return 'url(#' + prefix + '-flip-pat-' + party + ')';
    },

    getDistrictBoxStyle: function (stateCode, districtName, districtResult) {
        var dres = districtResult;
        if (!dres && typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation) {
            var split = Counties.calculateStateElectoralAllocation(stateCode, { useReportedVotes: true });
            var list = split && split.districtResults ? split.districtResults : [];
            for (var i = 0; i < list.length; i++) {
                if (list[i].district === districtName) { dres = list[i]; break; }
            }
        }

        var votes = dres ? dres.votes : {};
        var leader = this.getVoteLeaderData(votes || {});
        var state = gameData.states[stateCode] || {};
        if (this.isShiftMapMode()) {
            var shift = this.computeDistrictShiftForYear(districtName, this.getActiveShiftYear());
            return 'background:' + (shift === null ? '#444444' : Utils.getShiftColor(shift)) + ';';
        }
        if (this.mapMode === 'projected') {
            if (!state.called || !dres) return 'background:#444444;';
            var winner = dres.winner || leader.leader;
            var baseWinner = DISTRICT_RESULTS_2024[districtName];
            if (baseWinner && winner && baseWinner !== winner) {
                var colors = {
                    D: ['#00AEF3', '#00577a'], R: ['#E81B23', '#830f14'],
                    G: ['#198754', '#0c4729'], L: ['#fd7e14', '#884208'],
                    I: ['#9B59B6', '#4d2a5d'], PSL: ['#CC0000', '#6b0000']
                };
                var pair = colors[winner] || ['#777', '#333'];
                return 'background:repeating-linear-gradient(135deg,' + pair[0] + ' 0,' + pair[0] + ' 6px,' + pair[1] + ' 6px,' + pair[1] + ' 12px);';
            }
            return 'background:' + this.getPartyColor(winner) + ';';
        }
        if (!dres || leader.totalVotes <= 0) return 'background:#333333;';
        return 'background:' + Utils.getMarginColor(Math.abs(leader.marginPct), leader.leader) + ';';
    },

    refreshDistrictBoxColors: function () {
        var boxes = document.querySelectorAll('#election-sidebar .district-box');
        for (var i = 0; i < boxes.length; i++) {
            var box = boxes[i];
            var district = box.getAttribute('data-district');
            if (!district) continue;
            var stateCode = district.substring(0, 2);
            box.style.cssText = this.getDistrictBoxStyle(stateCode, district, null);
        }
    },

    refreshCurrentMapView: function () {
        this.colorElectionMap();
        if (gameData.electionCountyViewState) {
            this.updateCountyElectionColors();
            this.updateCountyViewTitle(gameData.electionCountyViewState);
        }
        if (gameData.electionCountyViewState && gameData.electionSelectedCounty) {
            this.showCountyDetail(gameData.electionSelectedCounty, true);
        } else if (gameData.electionSelectedState) {
            this.selectState(gameData.electionSelectedState, true);
        } else {
            this.refreshDistrictBoxColors();
        }
        this.updateHoveredTooltip();
    },

    loadElectionMap: function () {
        var self = this;
        var wrapper = document.getElementById('election-map-wrapper');

        var xhr = new XMLHttpRequest();
        xhr.open('GET', 'map.svg', true);
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4 && xhr.status === 200) {
                var parser = new DOMParser();
                var svgDoc = parser.parseFromString(xhr.responseText, 'image/svg+xml');
                var svg = svgDoc.querySelector('svg');

                if (svg) {
                    svg.id = 'election-map-svg';

                    self.injectFlipPatterns(svg, 'state');

                    var paths = svg.querySelectorAll('path');
                    for (var i = 0; i < paths.length; i++) {
                        var path = paths[i];
                        var code = path.id;
                        if (code && gameData.states[code]) {
                            path.style.cursor = 'pointer';
                            (function (c) {
                                path.onclick = function () { Election.selectState(c); };
                                path.ondblclick = function (e) {
                                    e.stopPropagation();
                                    if (typeof Counties !== 'undefined') {
                                        Election.openCountyView(c);
                                    }
                                };
                                path.onmousemove = function (e) { Election.showMapTooltip(e, c); };
                                path.onmouseleave = function () { Election.hideMapTooltip(); };
                            })(code);
                        }
                    }
                    var titleElements = svg.querySelectorAll('title');
                    for (var j = 0; j < titleElements.length; j++) {
                        if (titleElements[j].parentNode) {
                            titleElements[j].parentNode.removeChild(titleElements[j]);
                        }
                    }

                    svg.onclick = function (e) {
                        if (e.target.tagName !== 'path') {
                            Election.showNationalSummary();
                        }
                    };

                    wrapper.innerHTML = '';
                    wrapper.appendChild(svg);
                    self.colorElectionMap();
                }
            }
        };
        xhr.send();
    },

    // State polls can close in more than one time zone; the state is fully
    // closed only after its last county closes. Counties use their own flag.
    pollsAreClosed: function (area, stateCode) {
        if (stateCode && this.statePollCloseTimes && this.statePollCloseTimes[stateCode] != null && Number.isFinite(Number(this.statePollCloseTimes[stateCode]))) {
            return Number(this.time) >= Number(this.statePollCloseTimes[stateCode]);
        }
        return !!(area && area.pollsClosed);
    },
    unreportedFill: function (area, stateCode) {
        return this.pollsAreClosed(area, stateCode) ? '#555b63' : '#25282d';
    },
    unreportedLabel: function (area, stateCode) {
        return this.pollsAreClosed(area, stateCode) ? 'Awaiting Results' : 'Polls Not Yet Closed';
    },

    colorElectionMap: function () {
        var svgMap = this.stateSvgMap || (this.stateSvgMap = {});
        for (var code in gameData.states) {
            var s = gameData.states[code];
            var path = svgMap[code];
            if (!path) {
                path = document.querySelector('#election-map-svg #' + code);
                if (path) svgMap[code] = path;
                else continue;
            }

            var targetFill = '#333333';
            if (!(Number(s.reportedPct) > 0)) {
                targetFill = this.unreportedFill(s, code);
            } else if (this.isShiftMapMode()) {
                var shiftYear = this.getActiveShiftYear();
                if (s.reportedPct > 0 && this.historicalMargins[shiftYear]) {
                    var shift = this.computeStateShiftForYear(code, shiftYear);
                    targetFill = shift === null ? '#444444' : Utils.getShiftColor(shift);
                } else {
                    targetFill = '#444444';
                }
            } else if (this.mapMode === 'projected') {
                if (s.called || s.reportedPct >= 99.5) {
                    var displayWinner = s.calledFor || (s.reportedPct >= 99.5 && this.getVoteLeaderData(s.reportedVotes).leader);
                    if (displayWinner) {
                        var result2024 = RESULTS_2024[code];
                        var isFlip = result2024 && result2024 !== displayWinner;
                        targetFill = isFlip
                            ? this.getFlipPatternFill('state', displayWinner)
                            : this.getPartyColor(displayWinner);
                    } else {
                        targetFill = '#444444';
                    }
                } else {
                    targetFill = '#444444';
                }
            } else {
                // leader mode
                if (s.reportedPct > 0) {
                    var rV = s.reportedVotes;
                    var total = (rV.D || 0) + (rV.R || 0) + (rV.G || 0) + (rV.L || 0) + (rV.PSL || 0) + (rV.I || 0);
                    var sortedParties = Object.keys(rV).sort(function (a, b) { return (rV[b] || 0) - (rV[a] || 0); });
                    var p1 = sortedParties[0] || 'D';
                    var p2 = sortedParties[1];
                    var pctMargin = total > 0 ? (((rV[p1] || 0) - (rV[p2] || 0)) / total) * 100 : 0;
                    targetFill = Utils.getMarginColor(pctMargin, p1);
                } else {
                    targetFill = '#333333';
                }
            }

            if (path._lastFill !== targetFill) {
                path.style.fill = targetFill;
                path._lastFill = targetFill;
            }
        }
    },

    selectState: function (code, forceRefresh) {
        var s = gameData.states[code];
        if (!s) return;
        if (gameData.electionSelectedState !== code) {
            gameData.electionSelectedState = code;
            gameData.electionSelectedDistrict = null;
        }
        var container = document.getElementById('election-state-info');
        if (!container) return;
        container.classList.remove('hidden');

        // Live reporting updates ten times per second. Replacing sidebar DOM while
        // the user is hovering over or clicking a button causes the click event to be lost.
        // Hold the existing sidebar while any interactive element or modal is active.
        var hasActiveModal = document.getElementById('polls-history-modal') && !document.getElementById('polls-history-modal').classList.contains('hidden');
        if (!forceRefresh && (hasActiveModal || (container.querySelector && container.querySelector('button:hover, button:active, .district-box:hover, .county-drill-btn:hover, input:hover')))) return;

        var selectedDistrict = gameData.electionSelectedDistrict;
        var split = (code === 'ME' || code === 'NE') && typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation
            ? Counties.calculateStateElectoralAllocation(code, { useReportedVotes: true })
            : null;

        var currentDres = null;
        if (selectedDistrict && split && split.districtResults) {
            for (var drIdx = 0; drIdx < split.districtResults.length; drIdx++) {
                if (split.districtResults[drIdx].district === selectedDistrict) {
                    currentDres = split.districtResults[drIdx];
                    break;
                }
            }
        }

        // Build projection status
        var projStatus = null;
        var stateDisplayWinner = s.reportedPct >= 100 ? this.getVoteLeaderData(s.reportedVotes).leader : s.calledFor;
        if (s.called || s.reportedPct >= 100) {
            var calledClass = stateDisplayWinner === 'D' ? 'called-dem' : (stateDisplayWinner === 'R' ? 'called-rep' : 'called-third');
            projStatus = { text: '✓ CALLED FOR ' + this.getCandidateNameForParty(stateDisplayWinner), cssClass: calledClass };
        } else if (s.reportedPct >= 100) {
            projStatus = { text: 'TOO CLOSE TO CALL', cssClass: '' };
        } else if (s.reportedPct > 0) {
            projStatus = { text: Math.floor(s.reportedPct) + '% REPORTING — COUNTING', cssClass: '' };
        } else {
            projStatus = { text: this.unreportedLabel(s, code), cssClass: '' };
        }

        var headerTitle = s.name;
        var evDisplay = s.ev + ' EV';
        if (selectedDistrict) evDisplay = '1 EV';

        var html = '<div class="elec-state-header">';
        html += '<div style="display: flex; align-items: center; flex-wrap: wrap; gap: 10px;">';
        html += '<h2 style="margin: 0;">' + headerTitle + '</h2>';

        if (code === 'ME' || code === 'NE') {
            html += '<div class="sp-districts" style="display: flex; gap: 5px; flex-wrap: wrap;">';
            if (split && split.districtResults) {
                var dresList = split.districtResults.slice();
                dresList.sort(function (a, b) { return a.district.localeCompare(b.district); });

                for (var r = 0; r < dresList.length; r++) {
                    var dres = dresList[r];
                    var distName = dres.district;
                    var districtStyle = this.getDistrictBoxStyle(code, distName, dres);
                    var activeClass = (selectedDistrict === distName) ? ' active' : '';
                    html += `<div class="district-box${activeClass}" data-district="${distName}" style="${districtStyle}" onclick="Election.clickElectionCountyDistrict('${code}', '${distName}')" onmousemove="Election.showDistrictTooltip(event, '${code}', '${distName}')" onmouseleave="Election.hideMapTooltip()">${distName}</div>`;
                }
            }
            html += '</div>';
        }
        html += '</div>';
        html += '<span class="elec-ev-badge">' + evDisplay + '</span>';
        html += '</div>';

        if ((code === 'NE' || code === 'ME') && !selectedDistrict && this.stateCallAllocations[code]) {
            var splitAlloc = this.stateCallAllocations[code];
            html += '<div class="elec-reporting">Split EV: D+' + (splitAlloc.D || 0) + ' | R+' + (splitAlloc.R || 0) + ' | 3rd+' +
                ((splitAlloc.G || 0) + (splitAlloc.L || 0) + (splitAlloc.I || 0) + (splitAlloc.PSL || 0)) + '</div>';
        }
        html += '<div class="elec-reporting"><span id="elec-pct-reporting">' + Math.floor(s.reportedPct) + '%</span> Reporting</div>';
        var shiftYear = this.analysisMode ? this.getActiveShiftYear() : null;
        var votesToRender = (selectedDistrict && currentDres) ? currentDres.votes : s.reportedVotes;
        var evToRender = selectedDistrict ? 1 : s.ev;
        var targetToRender = selectedDistrict || code;
        html += Utils.buildElectionRankedListHTML(votesToRender, s.reportedPct, evToRender, projStatus, targetToRender, shiftYear);
        var inCountyView = gameData.electionCountyViewState === code;
        if (!inCountyView) {
            html += `<button class="county-drill-btn" onclick="Election.openCountyView('${code}')">VIEW COUNTY RESULTS</button>`;
        } else {
            html += '<div class="elec-state-hint">Click any county for its breakdown.</div>';
        }
        html += this.buildHistoricalComparisonPanel(selectedDistrict || code);

        container.innerHTML = html;
    },

    showNationalSummary: function (forceRefresh) {
        gameData.electionSelectedState = null;
        var container = document.getElementById('election-state-info');
        if (!container) return;
        container.classList.remove('hidden');

        var hasActiveModal = document.getElementById('polls-history-modal') && !document.getElementById('polls-history-modal').classList.contains('hidden');
        if (!forceRefresh && (hasActiveModal || (container.querySelector && container.querySelector('button:hover, button:active, .district-box:hover, .county-drill-btn:hover, input:hover')))) return;

        var totalVotes = this.totalReportedVotes || 0;
        var evTotals = [
            { party: 'D', ev: this.demEV },
            { party: 'R', ev: this.repEV }
        ];
        if (gameData.thirdPartiesEnabled) {
            evTotals.push({ party: 'T', ev: this.thirdPartyEV });
        }
        evTotals.sort(function (a, b) { return b.ev - a.ev; });
        var leaderEV = evTotals[0].ev;
        var leaderParty = evTotals[0].party;

        var projStatus = null;
        if (this.winnerShown || leaderEV >= 270) {
            var projectedParty = leaderParty;
            if (leaderParty === 'T') {
                var thirdTotals = { G: 0, L: 0, I: 0, PSL: 0 };
                Object.values(this.stateCallAllocations || {}).forEach(function (allocation) {
                    Object.keys(thirdTotals).forEach(function (party) { thirdTotals[party] += Number(allocation[party]) || 0; });
                });
                projectedParty = Object.keys(thirdTotals).sort(function (a, b) { return thirdTotals[b] - thirdTotals[a]; })[0];
            }
            projStatus = { text: '✓ PROJECTED WINNER: ' + this.getCandidateNameForParty(projectedParty), cssClass: (leaderParty === 'D' ? 'called-dem' : (leaderParty === 'R' ? 'called-rep' : 'called-third')) };
        } else {
            projStatus = { text: 'NATIONAL POPULAR VOTE — COUNTING', cssClass: '' };
        }

        var html = '<div class="elec-state-header">';
        html += '<h2>United States of America</h2>';
        html += '<span class="elec-ev-badge">538 EV</span>';
        html += '</div>';

        var marginStr = '';
        var dVotes = this.nationalPopularVotes.D || 0;
        var rVotes = this.nationalPopularVotes.R || 0;
        if (totalVotes > 0) {
            var marginPct = Math.abs(dVotes - rVotes) / totalVotes * 100;
            marginStr = (dVotes >= rVotes ? 'D+' : 'R+') + marginPct.toFixed(1);
        }

        html += '<div class="elec-reporting">Total Votes: ' + totalVotes.toLocaleString() + ' | Margin: ' + marginStr + '</div>';
        var shiftYear = this.analysisMode ? this.getActiveShiftYear() : null;
        html += Utils.buildElectionRankedListHTML(this.nationalPopularVotes, 100, 538, projStatus, 'USA', shiftYear);

        container.innerHTML = html;
    },

    addFeedItem: function (text) {
        var feed = document.getElementById('election-feed-content');
        if (!feed) return;
        var item = document.createElement('div');
        item.className = 'feed-item';
        item.innerHTML = '<span class="feed-time">' + Utils.formatTime(this.time) + '</span><span class="feed-text">' + text + '</span>';
        feed.insertBefore(item, feed.firstChild);
    },

    updateRaceCallChip: function (code, party) {
        var container = document.getElementById('race-calls-content');
        if (!container) return;
        var chips = container.querySelectorAll('.race-call-chip');
        var found = false;
        for (var i = 0; i < chips.length; i++) {
            if (chips[i].innerText === code) {
                var chipClass = party === 'D' ? 'dem' : (party === 'R' ? 'rep' : 'third');
                chips[i].className = 'race-call-chip ' + chipClass;
                if (party !== 'D' && party !== 'R') {
                    chips[i].style.background = this.getPartyColor(party);
                } else {
                    chips[i].style.background = '';
                }
                found = true;
                break;
            }
        }
        if (!found) {
            this.addRaceCall(code, party);
        }
    },

    addRaceCall: function (code, party) {
        var container = document.getElementById('race-calls-content');
        if (!container) return;
        var chips = container.querySelectorAll('.race-call-chip');
        for (var i = 0; i < chips.length; i++) {
            if (chips[i].innerText === code) {
                this.updateRaceCallChip(code, party);
                return;
            }
        }
        var chip = document.createElement('span');
        var chipClass = party === 'D' ? 'dem' : (party === 'R' ? 'rep' : 'third');
        chip.className = 'race-call-chip ' + chipClass;
        if (party !== 'D' && party !== 'R') {
            chip.style.background = this.getPartyColor(party);
        }
        chip.innerText = code;
        container.appendChild(chip);
    },

    showWinner: function () {
        this.winnerShown = true;
        // Determine winner by plurality of electoral votes
        var evTotals = [
            { party: 'D', ev: this.demEV },
            { party: 'R', ev: this.repEV }
        ];
        if (gameData.thirdPartiesEnabled) {
            evTotals.push({ party: 'T', ev: this.thirdPartyEV });
        }
        evTotals.sort(function (a, b) { return b.ev - a.ev; });
        var winner = evTotals[0].party;

        var cand, partyLabel, evCount;
        if (winner === 'D') {
            cand = gameData.demTicket.pres;
            partyLabel = 'Democratic Party';
            evCount = this.demEV;
        } else if (winner === 'R') {
            cand = gameData.repTicket.pres;
            partyLabel = 'Republican Party';
            evCount = this.repEV;
        } else {
            cand = gameData.candidate;
            partyLabel = PARTIES[gameData.selectedParty] ? PARTIES[gameData.selectedParty].name.toUpperCase() : 'THIRD PARTY';
            evCount = this.thirdPartyEV;
        }

        document.getElementById('winner-img').src = cand ? cand.img : 'images/scenario.jpg';
        document.getElementById('winner-name').innerText = cand ? cand.name : this.getPartyLabel(winner);
        document.getElementById('winner-party').innerText = partyLabel;
        document.getElementById('winner-ev-count').innerText = evCount;
        document.getElementById('winner-overlay').classList.remove('hidden');
    },

    buildVictoryNarrative: function (tickets, winnerEV, loserEV) {
        var winnerParty = tickets[0].party;
        var winnerName = tickets[0].ticket && tickets[0].ticket.pres ? tickets[0].ticket.pres.name : this.getPartyLabel(winnerParty);
        var margin = winnerEV - loserEV;
        var pvWinner = this.nationalPopularVotes.D >= this.nationalPopularVotes.R ? 'D' : 'R';
        var wonPopular = winnerParty === pvWinner;

        var style = 'narrow';
        if (winnerEV >= VICTORY_LANDSLIDE_EV_THRESHOLD || margin >= VICTORY_LANDSLIDE_MARGIN_THRESHOLD) style = 'landslide';
        else if (winnerEV >= VICTORY_CLEAR_EV_THRESHOLD || margin >= VICTORY_CLEAR_MARGIN_THRESHOLD) style = 'clear';

        if (winnerParty !== 'D' && winnerParty !== 'R') {
            return winnerName + ' delivered a historic third-party breakthrough, converting outsider energy into an Electoral College victory and forcing a major coalition realignment.';
        }
        if (style === 'landslide') {
            return winnerName + ' secured a commanding Electoral College victory, building a broad coalition that overwhelmed the opposition across multiple regions.';
        }
        if (style === 'clear' && wonPopular) {
            return winnerName + ' won with a clear Electoral and popular-vote mandate, combining turnout strength with favorable county-level demographic shifts.';
        }
        if (style === 'clear' && !wonPopular) {
            return winnerName + ' won the Electoral College despite trailing nationally in the popular vote, showing how regional efficiency can outweigh raw vote totals.';
        }
        return winnerName + ' eked out a narrow win in a razor-tight map, where turnout and late-reporting county batches made the decisive difference.';
    },

    buildCoalitionBreakdownHTML: function () {
        if (!Counties || !Counties.countyData || !Counties.getCountyGroupShare) return '';
        var groups = Counties.DEMOGRAPHIC_POOL_GROUPS || [];
        var totalPop = 0;
        for (var fips in Counties.countyData) {
            totalPop += Counties.countyData[fips].p || 0;
        }
        if (totalPop <= 0 || !groups.length) return '';

        var rows = [];
        for (var i = 0; i < groups.length; i++) {
            var groupId = groups[i];
            var weightedPop = 0;
            for (var cfips in Counties.countyData) {
                var county = Counties.countyData[cfips];
                var share = Counties.getCountyGroupShare(county, groupId) || 0;
                weightedPop += (county.p || 0) * share;
            }
            var nationalPct = (weightedPop / totalPop) * 100;
            var support = Counties.getGroupSupportByParty(groupId, null);
            rows.push({
                id: groupId,
                popPct: nationalPct,
                d: support.D || 0,
                r: support.R || 0,
                third: (support.G || 0) + (support.L || 0) + (support.I || 0) + (support.PSL || 0),
                turnout: ((gameData.interestGroupTurnout && gameData.interestGroupTurnout[groupId]) || DEFAULT_INTEREST_GROUP_TURNOUT_RATE) * COALITION_BASE_TURNOUT_PCT,
                change: ((gameData.interestGroupChanges && gameData.interestGroupChanges[groupId] && gameData.interestGroupChanges[groupId][gameData.candidate && gameData.candidate.id]) || 0)
            });
        }
        rows.sort(function (a, b) { return b.popPct - a.popPct; });

        var html = '<div class="campaign-summary"><h2>COALITION BREAKDOWN</h2><div class="coalition-table">';
        html += '<div class="coalition-row coalition-head"><span>Group</span><span>National %</span><span>Dem</span><span>Rep</span><span>3rd</span><span>Turnout</span><span>Δ</span></div>';
        for (var r = 0; r < Math.min(rows.length, 10); r++) {
            var row = rows[r];
            html += '<div class="coalition-row"><span>' + row.id.toUpperCase() + '</span><span>' + row.popPct.toFixed(1) + '%</span><span>' +
                row.d.toFixed(1) + '%</span><span>' + row.r.toFixed(1) + '%</span><span>' + row.third.toFixed(1) +
                '%</span><span>' + row.turnout.toFixed(0) + '%</span><span>' + (row.change >= 0 ? '+' : '') + row.change.toFixed(1) + '</span></div>';
        }
        html += '</div></div>';
        return html;
    },

    buildDistrictAnalysisHTML: function () {
        if (!Counties || !Counties.calculateStateElectoralAllocation) return '';
        var states = ['ME', 'NE'];
        var html = '<div class="campaign-summary"><h2>DISTRICT ANALYSIS</h2>';
        for (var i = 0; i < states.length; i++) {
            var code = states[i];
            var result = Counties.calculateStateElectoralAllocation(code, { useReportedVotes: true });
            if (!result || !result.isSplitState) continue;
            html += '<div class="district-analysis-block"><strong>' + code + '</strong> ';
            html += '(Statewide: ' + this.getPartyLabel(result.statewideWinner) + ' +' + (result.statewideEV || 2) + ' EV)';
            for (var d = 0; d < result.districtResults.length; d++) {
                var dr = result.districtResults[d];
                html += '<div class="district-analysis-row">' + dr.district + ': ' + this.getPartyLabel(dr.winner) + ' wins 1 EV</div>';
            }
            html += '</div>';
        }
        html += '</div>';
        return html;
    },

    buildSpoilerAnalysisHTML: function () {
        if (!gameData.thirdPartiesEnabled) return '';
        var dem = this.nationalPopularVotes.D || 0;
        var rep = this.nationalPopularVotes.R || 0;
        var third = (this.nationalPopularVotes.G || 0) + (this.nationalPopularVotes.L || 0) + (this.nationalPopularVotes.I || 0) + (this.nationalPopularVotes.PSL || 0);
        var major = dem + rep;
        if (major <= 0 || third <= 0) return '';
        var demNoThird = dem + (third * (dem / major));
        var repNoThird = rep + (third * (rep / major));
        var html = '<div class="campaign-summary"><h2>VOTE SPLIT ESTIMATE</h2>';
        html += '<p>If third-party ballots redistributed proportionally to major-party shares: ';
        html += 'Democrats ' + Math.round(demNoThird).toLocaleString() + ' vs Republicans ' + Math.round(repNoThird).toLocaleString() + '.</p>';
        html += '</div>';
        return html;
    },

    // The results screen is deliberately built from counted ballots rather
    // than from the last campaign poll. County returns are the authoritative
    // result in the simulator; the demographic and issue sections below are
    // transparent, scenario-specific estimates layered on top of those
    // returns so the player can see exactly what is measured versus modeled.
    buildFinalAnalysis: function () {
        var self = this;
        var partyKeys = ['D', 'R'];
        if (gameData.thirdPartiesEnabled) partyKeys = partyKeys.concat(['G', 'L', 'I', 'PSL']);
        var partyVotes = { D: 0, R: 0, G: 0, L: 0, I: 0, PSL: 0 };
        var totalVotes = 0;
        partyKeys.forEach(function (party) { partyVotes[party] = self.nationalPopularVotes[party] || 0; totalVotes += partyVotes[party]; });

        var stateRows = [];
        Object.keys(gameData.states || {}).forEach(function (code) {
            var state = gameData.states[code];
            var votes = state.reportedVotes || {};
            var leader = self.getVoteLeaderData(votes);
            if (!leader || leader.totalVotes <= 0) return;
            var signedMargin = leader.leader === 'D' ? leader.marginPct : leader.leader === 'R' ? -leader.marginPct : 0;
            var historicalMargin = null;
            var historicalState = self.historicalStateVotes && self.historicalStateVotes[2024] && self.historicalStateVotes[2024][code];
            if (historicalState) {
                if (historicalState.m !== undefined) historicalMargin = Number(historicalState.m);
                else if (historicalState.tot) historicalMargin = ((historicalState.d || 0) - (historicalState.r || 0)) / historicalState.tot * 100;
            }
            if (historicalMargin === null && RESULTS_2024[code]) historicalMargin = RESULTS_2024[code] === 'D' ? 0.01 : -0.01;
            stateRows.push({
                code: code,
                name: state.name || code,
                ev: state.ev || 0,
                winner: leader.leader,
                totalVotes: leader.totalVotes,
                marginPct: leader.marginPct,
                signedMargin: signedMargin,
                baselineWinner: RESULTS_2024[code] || null,
                shift: historicalMargin === null ? null : signedMargin - historicalMargin
            });
        });

        var countyRows = [];
        if (typeof Counties !== 'undefined' && Counties.countyData) {
            Object.keys(Counties.countyData).forEach(function (fips) {
                var county = Counties.countyData[fips];
                var votes = county.reportedVotes || {};
                var leader = self.getVoteLeaderData(votes);
                if (!leader || leader.totalVotes <= 0) return;
                var baselineWinner = self.getCounty2024Winner(fips);
                countyRows.push({
                    fips: String(fips).padStart(5, '0'),
                    name: Counties.formatCountyDisplayName ? Counties.formatCountyDisplayName(county.n || county.name || fips) : (county.n || county.name || fips),
                    state: county.s || county.stateCode || '',
                    winner: leader.leader,
                    baselineWinner: baselineWinner,
                    totalVotes: leader.totalVotes,
                    marginPct: leader.marginPct
                });
            });
        }

        var countyFlips = { D: [], R: [], other: [] };
        countyRows.forEach(function (row) {
            if (row.baselineWinner === 'R' && row.winner === 'D') countyFlips.D.push(row);
            else if (row.baselineWinner === 'D' && row.winner === 'R') countyFlips.R.push(row);
            else if (row.baselineWinner && row.baselineWinner !== row.winner) countyFlips.other.push(row);
        });
        countyFlips.D.sort(function (a, b) { return b.totalVotes - a.totalVotes; });
        countyFlips.R.sort(function (a, b) { return b.totalVotes - a.totalVotes; });
        countyFlips.other.sort(function (a, b) { return b.totalVotes - a.totalVotes; });

        var stateFlips = { D: [], R: [], other: [] };
        stateRows.forEach(function (row) {
            if (row.baselineWinner === 'R' && row.winner === 'D') stateFlips.D.push(row);
            else if (row.baselineWinner === 'D' && row.winner === 'R') stateFlips.R.push(row);
            else if (row.baselineWinner && row.baselineWinner !== row.winner) stateFlips.other.push(row);
        });

        var closeStates = stateRows.filter(function (row) { return row.winner === 'D' || row.winner === 'R'; }).slice().sort(function (a, b) { return a.marginPct - b.marginPct; }).slice(0, 6);
        var largestShifts = stateRows.filter(function (row) { return row.shift !== null && isFinite(row.shift); }).slice().sort(function (a, b) { return Math.abs(b.shift) - Math.abs(a.shift); }).slice(0, 6);

        // Reconstruct a final exit-poll-like distribution from final ballots
        // and the simulator's underlying electorate cells. The party totals
        // are raked back to the actual counted county totals, so this panel
        // cannot silently diverge from the result shown above. Unlike a
        // campaign poll, every share here is a final-voter choice: there is
        // no undecided category after ballots have been counted.
        var displayGroups = (typeof Counties !== 'undefined' && Counties.DEMOGRAPHIC_POOL_GROUPS) ? Counties.DEMOGRAPHIC_POOL_GROUPS.slice() : [];
        var groupStats = {};
        var preparedExitModel = null;
        if (typeof Electorate !== 'undefined' && Electorate.ready && Electorate.prepare) {
            try { preparedExitModel = Electorate.prepare(); } catch (e) { preparedExitModel = null; }
        }
        var exitCandidates = (preparedExitModel && preparedExitModel.candidates ? preparedExitModel.candidates : []).filter(function (candidate) {
            return partyKeys.indexOf(candidate.party) !== -1;
        }).map(function (candidate) {
            return { id: candidate.id, name: candidate.name || candidate.id, party: candidate.party };
        });
        function ensureGroup(id) {
            if (!groupStats[id]) groupStats[id] = { id: id, voters: 0, votes: { D: 0, R: 0, G: 0, L: 0, I: 0, PSL: 0 } };
            return groupStats[id];
        }
        function addGroupVotes(id, votes, voters) {
            if (!id || !votes || !(voters > 0)) return;
            var stat = ensureGroup(id);
            stat.voters += voters;
            partyKeys.forEach(function (party) { stat.votes[party] += Math.max(0, votes[party] || 0); });
        }
        if (typeof Counties !== 'undefined' && Counties.countyData) {
            Object.keys(Counties.countyData).forEach(function (fips) {
                var county = Counties.countyData[fips];
                var actual = county.reportedVotes || {};
                var actualTotal = 0;
                partyKeys.forEach(function (party) { actualTotal += Math.max(0, actual[party] || 0); });
                if (actualTotal <= 0) return;

                var modelResult = null;
                if (typeof Electorate !== 'undefined' && Electorate.ready && Electorate.countyResult) {
                    try { modelResult = Electorate.countyResult(county); } catch (e) { modelResult = null; }
                }
                var modelCandidates = preparedExitModel && preparedExitModel.candidates ? preparedExitModel.candidates : null;
                var modeledGroupTotal = {};
                var partyScale = {};
                if (modelResult && modelResult.cells && modelCandidates) {
                    var modeledPartyTotals = { D: 0, R: 0, G: 0, L: 0, I: 0, PSL: 0 };
                    modelResult.cells.forEach(function (cell) {
                        (cell.votes || []).forEach(function (value, index) {
                            var candidate = modelCandidates[index];
                            if (candidate && modeledPartyTotals[candidate.party] !== undefined) modeledPartyTotals[candidate.party] += Math.max(0, value || 0);
                        });
                    });
                    partyKeys.forEach(function (party) {
                        partyScale[party] = modeledPartyTotals[party] > 0 ? Math.max(0, actual[party] || 0) / modeledPartyTotals[party] : 0;
                    });
                    modelResult.cells.forEach(function (cell) {
                        var modelByParty = { D: 0, R: 0, G: 0, L: 0, I: 0, PSL: 0 };
                        (cell.votes || []).forEach(function (value, index) {
                            var candidate = modelCandidates[index];
                            if (candidate && modelByParty[candidate.party] !== undefined) modelByParty[candidate.party] += Math.max(0, value || 0);
                        });
                        var modelCellTotal = 0;
                        partyKeys.forEach(function (party) { modelCellTotal += modelByParty[party]; });
                        if (modelCellTotal <= 0) return;
                        var finalCellVotes = { D: 0, R: 0, G: 0, L: 0, I: 0, PSL: 0 };
                        partyKeys.forEach(function (party) {
                            // Scale each cell by the county-wide party ratio.
                            // Dividing by the cell's own party vote here would
                            // give every cell the county's entire party total.
                            finalCellVotes[party] = modelByParty[party] * (partyScale[party] || 0);
                        });
                        var finalCellTotal = 0;
                        partyKeys.forEach(function (party) { finalCellTotal += finalCellVotes[party]; });
                        if (finalCellTotal <= 0) finalCellTotal = actualTotal * (modelCellTotal / (modelResult.total || modelCellTotal));
                        addGroupVotes(cell.group, finalCellVotes, finalCellTotal);
                        if (typeof INTEREST_GROUPS !== 'undefined' && INTEREST_GROUPS[cell.group] && INTEREST_GROUPS[cell.group].parentId) {
                            addGroupVotes(INTEREST_GROUPS[cell.group].parentId, finalCellVotes, finalCellTotal);
                        }
                        modeledGroupTotal[cell.group] = (modeledGroupTotal[cell.group] || 0) + finalCellTotal;
                        if (typeof INTEREST_GROUPS !== 'undefined' && INTEREST_GROUPS[cell.group] && INTEREST_GROUPS[cell.group].parentId) {
                            var parentId = INTEREST_GROUPS[cell.group].parentId;
                            modeledGroupTotal[parentId] = (modeledGroupTotal[parentId] || 0) + finalCellTotal;
                        }
                    });
                }

                // Geography, education, occupation and age groups overlap the
                // exclusive racial/ethnic cells. Rebuild each group's final
                // vote distribution with its own response and turnout rate,
                // then apply the same county-level party raking. This avoids
                // giving every overlapping group the countywide party mix.
                displayGroups.forEach(function (groupId) {
                    if (modeledGroupTotal[groupId] > 0) return;
                    var share = Counties.getCountyGroupShare ? Counties.getCountyGroupShare(county, groupId) : 0;
                    share = Math.max(0, Math.min(1, Number(share) || 0));
                    if (!share) return;
                    var finalGroupVotes = { D: 0, R: 0, G: 0, L: 0, I: 0, PSL: 0 };
                    if (modelResult && modelCandidates && partyKeys.some(function (party) { return partyScale[party] > 0; })) {
                        var definition = typeof INTEREST_GROUPS !== 'undefined' ? INTEREST_GROUPS[groupId] : null;
                        var groupBase = Electorate.normalize(modelCandidates.map(function (candidate) {
                            var countyBase = Math.max(0.00001, ((county.simulationBaseV || county.v || {})[candidate.party] || 0) / 100);
                            var groupSupport = Math.max(0.01, (((definition && definition.support) || {})[candidate.party] || 1) / 50);
                            return countyBase * Math.pow(groupSupport, 0.3);
                        }));
                        var groupResponse = Electorate.response(county, groupId, groupBase);
                        var groupPool = Math.max(0, Number(modelResult.registered) || Number(county.regVoters) || 0) * share;
                        modelCandidates.forEach(function (candidate, index) {
                            var party = candidate.party;
                            if (finalGroupVotes[party] === undefined) return;
                            var modeledVotes = groupPool * Math.max(0, groupResponse.preferences[index] || 0) * Math.max(0, groupResponse.rates[index] || 0);
                            finalGroupVotes[party] += modeledVotes * (partyScale[party] || 0);
                        });
                    }
                    var finalGroupTotal = 0;
                    partyKeys.forEach(function (party) { finalGroupTotal += finalGroupVotes[party] || 0; });
                    if (finalGroupTotal <= 0) {
                        finalGroupTotal = actualTotal * share;
                        partyKeys.forEach(function (party) { finalGroupVotes[party] = finalGroupTotal * ((actual[party] || 0) / actualTotal); });
                    }
                    addGroupVotes(groupId, finalGroupVotes, finalGroupTotal);
                });
            });
        }

        var exitGroups = displayGroups.map(function (groupId) {
            var stat = groupStats[groupId] || ensureGroup(groupId);
            var voters = 0;
            partyKeys.forEach(function (party) { voters += stat.votes[party] || 0; });
            var definition = typeof INTEREST_GROUPS !== 'undefined' ? INTEREST_GROUPS[groupId] : null;
            return {
                id: groupId,
                name: definition && definition.name ? definition.name : groupId,
                category: definition && definition.category ? definition.category : 'Voter community',
                description: definition && definition.description ? definition.description : '',
                voters: voters,
                shareOfCounted: totalVotes ? voters / totalVotes * 100 : 0,
                choices: exitCandidates.map(function (candidate) {
                    var votes = stat.votes[candidate.party] || 0;
                    return { id: candidate.id, name: candidate.name, party: candidate.party, votes: votes, share: voters ? votes / voters * 100 : 0 };
                }).filter(function (choice) { return choice.share > 0; }).sort(function (a, b) { return b.share - a.share; })
            };
        }).filter(function (group) { return group.voters > 0; });

        var issueTotals = {};
        var issueList = typeof CORE_ISSUES !== 'undefined' ? CORE_ISSUES : [];
        stateRows.forEach(function (row) {
            var stateSalience = gameData.issueSalience && gameData.issueSalience[row.code] ? gameData.issueSalience[row.code] : null;
            var defaultSalience = (typeof ISSUE_SALIENCE !== 'undefined' && ISSUE_SALIENCE.default) ? ISSUE_SALIENCE.default : {};
            issueList.forEach(function (issue) {
                var raw = stateSalience && stateSalience[issue.id] !== undefined ? stateSalience[issue.id] : (defaultSalience[issue.id] !== undefined ? defaultSalience[issue.id] : 2.5);
                issueTotals[issue.id] = (issueTotals[issue.id] || 0) + row.totalVotes * Math.max(0, Number(raw) || 0);
            });
        });
        var issueTotalWeight = Object.keys(issueTotals).reduce(function (sum, id) { return sum + issueTotals[id]; }, 0);
        var finalIssues = issueList.map(function (issue) {
            var weight = issueTotals[issue.id] || 0;
            return { id: issue.id, name: issue.name, category: issue.category, share: issueTotalWeight ? weight / issueTotalWeight * 100 : 0 };
        }).filter(function (issue) { return issue.share > 0; }).sort(function (a, b) { return b.share - a.share; }).slice(0, 8);

        var turnoutDenominator = 0;
        if (typeof Counties !== 'undefined' && Counties.countyData && Counties.getCountyRegisteredVoters) {
            Object.keys(Counties.countyData).forEach(function (fips) { turnoutDenominator += Math.max(0, Number(Counties.getCountyRegisteredVoters(Counties.countyData[fips])) || 0); });
        }
        var evWinner = this.demEV >= this.repEV && this.demEV >= this.thirdPartyEV ? 'D' : (this.repEV >= this.thirdPartyEV ? 'R' : 'T');
        var popularWinner = partyVotes.D >= partyVotes.R && partyVotes.D >= (partyVotes.G + partyVotes.L + partyVotes.I + partyVotes.PSL) ? 'D' : (partyVotes.R >= (partyVotes.G + partyVotes.L + partyVotes.I + partyVotes.PSL) ? 'R' : 'T');
        var winningTicket = evWinner === 'D' ? gameData.demTicket : evWinner === 'R' ? gameData.repTicket : { pres: gameData.candidate };
        var winnerName = winningTicket && winningTicket.pres ? winningTicket.pres.name : this.getPartyLabel(evWinner);

        return {
            partyVotes: partyVotes,
            totalVotes: totalVotes,
            turnoutDenominator: turnoutDenominator,
            turnoutPct: turnoutDenominator ? totalVotes / turnoutDenominator * 100 : null,
            stateRows: stateRows,
            countyRows: countyRows,
            countyFlips: countyFlips,
            stateFlips: stateFlips,
            closeStates: closeStates,
            largestShifts: largestShifts,
            exitGroups: exitGroups,
            finalIssues: finalIssues,
            evWinner: evWinner,
            popularWinner: popularWinner,
            winnerName: winnerName,
            campaignWeeks: Number(gameData.currentWeek) || 0
        };
    },

    buildFinalAnalysisHTML: function (analysis, tickets, winnerEV, loserEV) {
        var self = this;
        var esc = function (value) { return self.escapeHistoricalText(value); };
        var pct = function (value) { return Number(value || 0).toFixed(1) + '%'; };
        var partyLabel = function (party) { return party === 'D' ? 'Democratic' : party === 'R' ? 'Republican' : party === 'T' ? 'Third-party' : self.getPartyLabel(party); };
        var partyColor = function (party) { return self.getPartyColor(party === 'T' ? gameData.selectedParty : party) || '#9aa4b2'; };
        var majorMargin = analysis.totalVotes ? Math.abs((analysis.partyVotes.D || 0) - (analysis.partyVotes.R || 0)) / analysis.totalVotes * 100 : 0;
        var popularLead = (analysis.partyVotes.D || 0) >= (analysis.partyVotes.R || 0) ? 'D' : 'R';
        var winnerTicket = tickets[0] && tickets[0].ticket;
        var loserTicket = tickets[1] && tickets[1].ticket;
        var mandateText = analysis.evWinner === analysis.popularWinner
            ? 'The Electoral College winner also led the counted Democratic-versus-Republican popular vote in this scenario.'
            : 'The Electoral College winner and the counted Democratic-versus-Republican popular-vote leader differed; geography and state efficiency therefore mattered more than the national topline alone.';
        var flipNet = analysis.countyFlips.D.length - analysis.countyFlips.R.length;
        var flipText = flipNet === 0 ? 'The county map had no net two-party flip advantage.' : (flipNet > 0 ? 'The Democratic ticket posted a net ' + flipNet + '-county flip advantage.' : 'The Republican ticket posted a net ' + Math.abs(flipNet) + '-county flip advantage.');

        var html = '<section class="final-analysis" id="final-analysis-overview" aria-labelledby="final-analysis-title">';
        html += '<div class="final-analysis-intro"><span class="final-analysis-eyebrow">POST-ELECTION REVIEW · FINAL COUNT</span><h2 id="final-analysis-title">How this scenario was decided</h2>';
        html += '<p>This review uses the final reported ballots, final county winners, the campaign’s modeled electorate cells, and the scenario’s issue-salience inputs. It separates counted results from modeled interpretation so you can audit the map without mistaking a simulation estimate for an individual-level survey.</p></div>';
        html += '<div class="final-analysis-metrics" aria-label="Final election metrics">';
        html += '<div class="final-analysis-metric"><span>Electoral votes</span><strong>' + winnerEV + '–' + loserEV + '</strong><small>' + esc(partyLabel(analysis.evWinner)) + ' ticket first</small></div>';
        html += '<div class="final-analysis-metric"><span>Major-party margin</span><strong>' + (popularLead === 'D' ? 'D+' : 'R+') + majorMargin.toFixed(1) + '</strong><small>' + (analysis.totalVotes || 0).toLocaleString() + ' counted ballots</small></div>';
        html += '<div class="final-analysis-metric"><span>Counted turnout</span><strong>' + (analysis.turnoutPct === null ? '—' : pct(analysis.turnoutPct)) + '</strong><small>' + (analysis.turnoutDenominator ? 'registered-voter denominator' : 'denominator unavailable') + '</small></div>';
        html += '<div class="final-analysis-metric"><span>County movement</span><strong>' + analysis.countyFlips.D.length + ' D / ' + analysis.countyFlips.R.length + ' R</strong><small>two-party flips from 2024</small></div>';
        html += '</div>';

        html += '<details class="final-analysis-section" open><summary>Read the national result</summary><div class="final-analysis-copy">';
        html += '<p>' + esc(analysis.winnerName) + ' finished with ' + winnerEV + ' electoral votes, while the runner-up ticket received ' + loserEV + '. ' + mandateText + '</p>';
        html += '<div class="final-analysis-result-grid"><div><span>Democratic counted share</span><strong>' + pct(analysis.totalVotes ? analysis.partyVotes.D / analysis.totalVotes * 100 : 0) + '</strong></div><div><span>Republican counted share</span><strong>' + pct(analysis.totalVotes ? analysis.partyVotes.R / analysis.totalVotes * 100 : 0) + '</strong></div><div><span>Other counted share</span><strong>' + pct(analysis.totalVotes ? (analysis.totalVotes - analysis.partyVotes.D - analysis.partyVotes.R) / analysis.totalVotes * 100 : 0) + '</strong></div></div>';
        if (analysis.closeStates.length) {
            html += '<h3>Closest state finishes</h3><ul class="final-analysis-list">';
            analysis.closeStates.forEach(function (state) { html += '<li><strong>' + esc(state.name) + '</strong><span>' + esc(partyLabel(state.winner)) + ' by ' + pct(state.marginPct) + ' · ' + state.ev + ' EV</span></li>'; });
            html += '</ul>';
        }
        if (analysis.largestShifts.length) {
            html += '<h3>Largest modeled state movement from the 2024 reference</h3><ul class="final-analysis-list">';
            analysis.largestShifts.forEach(function (state) { var direction = state.shift >= 0 ? 'toward Democrats' : 'toward Republicans'; html += '<li><strong>' + esc(state.name) + '</strong><span>' + (state.shift >= 0 ? '+' : '') + state.shift.toFixed(1) + ' points ' + direction + '</span></li>'; });
            html += '</ul>';
        }
        html += '</div></details>';

        html += '<details class="final-analysis-section" open><summary>County and state map movement</summary><div class="final-analysis-copy"><p>' + esc(flipText) + ' These are counted county winners compared with the simulator’s 2024 county reference; a third-party change is shown separately.</p>';
        html += '<div class="final-flip-grid"><article><h3>Republican → Democratic</h3><strong class="final-flip-number dem-text">' + analysis.countyFlips.D.length + '</strong><span>counties</span><ul class="final-flip-list">';
        analysis.countyFlips.D.slice(0, 8).forEach(function (row) { html += '<li><span>' + esc(row.name) + (row.state ? ', ' + esc(row.state) : '') + '</span><small>' + row.totalVotes.toLocaleString() + ' ballots</small></li>'; });
        if (!analysis.countyFlips.D.length) html += '<li><span>No two-party flips</span></li>';
        html += '</ul></article><article><h3>Democratic → Republican</h3><strong class="final-flip-number rep-text">' + analysis.countyFlips.R.length + '</strong><span>counties</span><ul class="final-flip-list">';
        analysis.countyFlips.R.slice(0, 8).forEach(function (row) { html += '<li><span>' + esc(row.name) + (row.state ? ', ' + esc(row.state) : '') + '</span><small>' + row.totalVotes.toLocaleString() + ' ballots</small></li>'; });
        if (!analysis.countyFlips.R.length) html += '<li><span>No two-party flips</span></li>';
        html += '</ul></article></div>';
        if (analysis.stateFlips.D.length || analysis.stateFlips.R.length) {
            html += '<p class="final-analysis-note"><strong>State-level movement:</strong> ' + analysis.stateFlips.D.length + ' states moved from Republican to Democratic control and ' + analysis.stateFlips.R.length + ' moved in the opposite direction.</p>';
        }
        html += '</div></details>';

        self.latestAnalysisData = analysis;
        html += self.renderExitPollSection(analysis);

        html += '<details class="final-analysis-section" open><summary>Issue environment among final voters</summary><div class="final-analysis-copy"><p>The bars below combine final counted-vote weight with the scenario’s final state issue-salience inputs. They describe the modeled issue environment that shaped the electorate, not responses from a post-election survey.</p><div class="final-issue-list">';
        analysis.finalIssues.forEach(function (issue) { html += '<div class="final-issue-row"><div><strong>' + esc(issue.name) + '</strong><span>' + esc(issue.category) + '</span></div><div class="final-issue-track"><i style="width:' + issue.share.toFixed(2) + '%"></i></div><strong>' + pct(issue.share) + '</strong></div>'; });
        html += '</div></div></details>';

        html += '<details class="final-analysis-section" open><summary>Campaign takeaways for this scenario</summary><div class="final-analysis-copy"><div class="final-takeaway-grid">';
        var topIssue = analysis.finalIssues[0];
        var playerTicketName = gameData.candidate && gameData.candidate.name ? gameData.candidate.name : (winnerTicket && winnerTicket.pres ? winnerTicket.pres.name : 'The player ticket');
        var takeaways = [
            '<strong>Coalition result:</strong> ' + esc(playerTicketName) + ' finished ' + (analysis.evWinner === gameData.selectedParty ? 'with the winning electoral-vote coalition' : 'short of the winning electoral-vote coalition') + '. The final group panel shows where the ticket’s modeled support was concentrated among people who actually voted.',
            '<strong>Map mechanics:</strong> ' + esc(flipText) + ' County flips are a finer-grained explanation of the map than state totals alone, especially in split-EV states.',
            '<strong>Issue context:</strong> ' + (topIssue ? '<strong>' + esc(topIssue.name) + '</strong> was the largest modeled final-voter salience component at ' + pct(topIssue.share) + '.' : 'Issue-salience inputs were not available for this run.') + ' Use the issue-position and action history panels to connect that environment to campaign choices.',
            '<strong>Method lesson:</strong> Compare the polling-history button on each state with this final panel. Polls show the information available during the campaign; this screen shows the completed count and the model’s post-election interpretation.'
        ];
        takeaways.forEach(function (text) { html += '<article class="final-takeaway-card">' + text + '</article>'; });
        html += '</div><p class="final-analysis-note">This section is scenario-specific: it changes with the ticket, campaign actions, turnout effects, ballot access, final county returns and issue-salience state. It is not a general claim about any candidate or electorate outside this simulation.</p></div></details>';

        html += '<details class="final-analysis-section"><summary>Methodology and accessibility notes</summary><div class="final-analysis-copy"><ul class="final-analysis-list"><li><strong>Counted results:</strong><span>final reported county ballots are aggregated into the national total and Electoral College allocation before this screen is built.</span></li><li><strong>Exit-poll-like demographics:</strong><span>final ballots are distributed through the existing electorate cells and re-raked to preserve the counted county party totals; overlapping groups are intentionally not additive.</span></li><li><strong>Issue section:</strong><span>state-specific salience and final counted-vote weights are summarized as a modeled context measure, not individual survey data.</span></li><li><strong>Accessible reading:</strong><span>sections are keyboard-operable disclosures, bars have text equivalents, color is paired with labels, and the layout collapses to one column without requiring horizontal scrolling.</span></li></ul></div></details>';
        html += '</section>';
        return html;
    },

    showFinalResults: function () {
        // Reconcile every call from the completed reported ballots before
        // calculating the winner. Incremental calls are intentionally allowed
        // during the count, but they must not override the final vote leader.
        this.finalizeReportedResults();

        // Determine winner and runner-up by EV count
        var tickets = [
            { ticket: gameData.demTicket, party: 'D', ev: this.demEV },
            { ticket: gameData.repTicket, party: 'R', ev: this.repEV }
        ];
        if (gameData.thirdPartiesEnabled && this.thirdPartyEV > 0) {
            tickets.push({ ticket: { pres: gameData.candidate, vp: gameData.vp }, party: gameData.selectedParty, ev: this.thirdPartyEV });
        }
        tickets.sort(function (a, b) { return b.ev - a.ev; });

        var winner = tickets[0].ticket;
        var winnerEV = tickets[0].ev;
        var loser = tickets[1].ticket;
        var loserEV = tickets[1].ev;
        var isPlayerWinner = tickets[0].party === gameData.selectedParty;
        var finalAnalysis = this.buildFinalAnalysis();
        this.finalAnalysis = finalAnalysis;

        // Build the final results overlay
        var resultsHTML = '<div class="final-results-content">';

        if (isPlayerWinner) {
            resultsHTML += '<div class="result-banner win">🎉 CONGRATULATIONS! 🎉</div>';
            resultsHTML += '<h1 class="result-title">VICTORY!</h1>';
        } else {
            resultsHTML += '<div class="result-banner lose">ELECTION RESULTS</div>';
            resultsHTML += '<h1 class="result-title">DEFEAT</h1>';
        }

        // Winner ticket
        resultsHTML += '<div class="result-ticket winner-ticket">';
        resultsHTML += '<div class="ticket-header">PRESIDENT-ELECT</div>';
        resultsHTML += '<div class="ticket-candidates">';
        resultsHTML += '<div class="ticket-pres">';
        resultsHTML += '<img src="' + (winner.pres ? winner.pres.img : 'images/scenario.jpg') + '" alt="' + this.escapeHistoricalText(winner.pres ? winner.pres.name : 'President-elect') + ' portrait">';
        resultsHTML += '<div>' + (winner.pres ? winner.pres.name : 'Candidate') + '</div>';
        resultsHTML += '</div>';
        resultsHTML += '<div class="ticket-vp">';
        resultsHTML += '<img src="' + (winner.vp ? winner.vp.img : 'images/scenario.jpg') + '" alt="' + this.escapeHistoricalText(winner.vp ? winner.vp.name : 'Running mate') + ' portrait">';
        resultsHTML += '<div>' + (winner.vp ? winner.vp.name : 'Running Mate') + '</div>';
        resultsHTML += '</div>';
        resultsHTML += '</div>';
        resultsHTML += '<div class="ticket-ev">' + winnerEV + ' Electoral Votes</div>';
        resultsHTML += '</div>';

        // Loser ticket
        resultsHTML += '<div class="result-ticket loser-ticket">';
        resultsHTML += '<div class="ticket-header">RUNNER-UP</div>';
        resultsHTML += '<div class="ticket-candidates">';
        resultsHTML += '<div class="ticket-pres">';
        resultsHTML += '<img src="' + (loser.pres ? loser.pres.img : 'images/scenario.jpg') + '" alt="' + this.escapeHistoricalText(loser.pres ? loser.pres.name : 'Runner-up candidate') + ' portrait">';
        resultsHTML += '<div>' + (loser.pres ? loser.pres.name : 'Candidate') + '</div>';
        resultsHTML += '</div>';
        resultsHTML += '<div class="ticket-vp">';
        resultsHTML += '<img src="' + (loser.vp ? loser.vp.img : 'images/scenario.jpg') + '" alt="' + this.escapeHistoricalText(loser.vp ? loser.vp.name : 'Running mate') + ' portrait">';
        resultsHTML += '<div>' + (loser.vp ? loser.vp.name : 'Running Mate') + '</div>';
        resultsHTML += '</div>';
        resultsHTML += '</div>';
        resultsHTML += '<div class="ticket-ev">' + loserEV + ' Electoral Votes</div>';
        resultsHTML += '</div>';

        // Third party results (if enabled and have EVs)
        if (gameData.thirdPartiesEnabled && this.thirdPartyEV > 0) {
            var thirdColor = this.getPartyColor(gameData.selectedParty);
            resultsHTML += '<div class="result-ticket" style="border-color: ' + thirdColor + ';">';
            resultsHTML += '<div class="ticket-header">THIRD PARTIES</div>';
            resultsHTML += '<div class="ticket-ev">' + this.thirdPartyEV + ' Electoral Votes</div>';
            resultsHTML += '</div>';
        }

        // Campaign summary
        resultsHTML += '<div class="campaign-summary">';
        resultsHTML += '<h2>CAMPAIGN SUMMARY</h2>';
        resultsHTML += '<p>' + this.buildVictoryNarrative(tickets, winnerEV, loserEV) + '</p>';
        resultsHTML += '</div>';
        resultsHTML += this.buildFinalAnalysisHTML(finalAnalysis, tickets, winnerEV, loserEV);
        resultsHTML += this.buildDistrictAnalysisHTML();
        resultsHTML += this.buildSpoilerAnalysisHTML();

        // Buttons
        resultsHTML += '<div class="result-buttons">';
        resultsHTML += '<button class="result-btn" onclick="Election.enterAnalysisMode()">OPEN ANALYSIS CENTER</button>';
        resultsHTML += '<button class="result-btn" onclick="Election.toggleResultsView()">VIEW ELECTION NIGHT</button>';
        resultsHTML += '<button class="result-btn" onclick="location.reload()">NEW CAMPAIGN</button>';
        resultsHTML += '</div>';

        resultsHTML += '</div>';

        // Create or update the final results overlay
        var overlay = document.getElementById('final-results-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'final-results-overlay';
            overlay.className = 'modal-overlay';
            document.body.appendChild(overlay);
        }
        overlay.innerHTML = resultsHTML;
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'final-analysis-title');
        overlay.classList.remove('hidden');
        var firstResultButton = overlay.querySelector('.result-btn');
        if (firstResultButton) setTimeout(function () { firstResultButton.focus(); }, 0);

        // Unlock the 2024 Shift map mode button now that all votes are counted
        var shift24Btn = document.getElementById('mode-shift2024');
        if (shift24Btn && Object.keys(this.data2024).length > 0) {
            shift24Btn.classList.remove('hidden');
        }
        var analysisBtn = document.getElementById('analysis-open-btn');
        if (analysisBtn) analysisBtn.classList.remove('hidden');
    },

    finalizeReportedResults: function () {
        this.demEV = 0;
        this.repEV = 0;
        this.thirdPartyEV = 0;
        this.stateCallAllocations = {};

        for (var code in gameData.states) {
            var state = gameData.states[code];
            this.aggregateCountyVotes(code);
            var allocationResult = (typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation)
                ? Counties.calculateStateElectoralAllocation(code, { useReportedVotes: true }) : null;
            var finalWinner = allocationResult && allocationResult.calledFor
                ? allocationResult.calledFor
                : this.getStateWinner(state);
            state.called = true;
            state.calledFor = finalWinner;
            this.awardEV(state, allocationResult ? allocationResult.allocation : null);
            this.stateCallAllocations[code] = allocationResult ? allocationResult.allocation : null;
        }
        this.updateNationalPopularVote();
    },

    toggleResultsView: function () {
        var finalResults = document.getElementById('final-results-overlay');
        if (finalResults) {
            finalResults.classList.toggle('hidden');
        }
    },

    closeWinnerOverlay: function () {
        document.getElementById('winner-overlay').classList.add('hidden');
    },

    togglePause: function () {
        this.paused = !this.paused;
        var btn = document.getElementById('btn-pause');
        if (btn) btn.innerText = this.paused ? '▶️' : '⏸️';
        if (!this.paused) {
            this.lastFrameTime = (typeof performance !== 'undefined' ? performance.now() : Date.now());
            if (!this.animationFrameId && !this.allVotesCounted) {
                this.startRenderLoop();
            }
        }
    },

    setSpeed: function (speed) {
        this.speed = speed;
        // Unpause when setting a new speed
        if (this.paused && speed > 0) {
            this.paused = false;
            var btn = document.getElementById('btn-pause');
            if (btn) btn.innerText = '⏸️';
            this.lastFrameTime = (typeof performance !== 'undefined' ? performance.now() : Date.now());
            if (!this.animationFrameId && !this.allVotesCounted) {
                this.startRenderLoop();
            }
        }
        var btns = document.querySelectorAll('.time-btn');
        for (var i = 0; i < btns.length; i++) {
            btns[i].classList.remove('active');
        }
        // Highlight the active speed button if it exists
        var activeBtn = document.getElementById('btn-' + speed + 'x');
        if (activeBtn) activeBtn.classList.add('active');
    },

    setMapMode: function (mode) {
        this.mapMode = mode;
        document.getElementById('mode-leader').classList.toggle('active', mode === 'leader');
        document.getElementById('mode-projected').classList.toggle('active', mode === 'projected');
        var shift24Btn = document.getElementById('mode-shift2024');
        if (shift24Btn) shift24Btn.classList.toggle('active', mode === 'shift2024');
        this.refreshCurrentMapView();
    },

    resetAnalysisUI: function () {
        var screen = document.getElementById('election-screen');
        if (screen) screen.classList.remove('analysis-mode');
        var controls = document.getElementById('analysis-controls');
        if (controls) controls.classList.add('hidden');
        var analysisBtn = document.getElementById('analysis-open-btn');
        if (analysisBtn) analysisBtn.classList.add('hidden');
        var banner = document.querySelector('.election-banner');
        if (banner) banner.innerText = 'ELECTION NIGHT IN AMERICA';
    },

    enterAnalysisMode: function () {
        if (this.analysisMode) return;
        this.analysisMode = true;
        this.preAnalysisPaused = this.paused;
        this.preAnalysisMapMode = this.mapMode;
        this.paused = true;

        var pauseBtn = document.getElementById('btn-pause');
        if (pauseBtn) pauseBtn.innerText = '▶️';

        var screen = document.getElementById('election-screen');
        if (screen) screen.classList.add('analysis-mode');
        var controls = document.getElementById('analysis-controls');
        if (controls) controls.classList.remove('hidden');
        var analysisBtn = document.getElementById('analysis-open-btn');
        if (analysisBtn) analysisBtn.classList.add('hidden');
        var banner = document.querySelector('.election-banner');
        if (banner) banner.innerText = 'ELECTION ANALYSIS CENTER';

        var overlay = document.getElementById('final-results-overlay');
        if (overlay) overlay.classList.add('hidden');

        this.setMapMode('shiftHistorical');
        this.populateAnalysisYearSelect();
    },


    renderExitPollSection: function (analysis) {
        var self = this;
        var filterVal = self.currentExitPollFilter || 'all';
        var cohortHtml = self.renderExitPollCohortContent(filterVal, analysis);

        var selectHtml = '<div class="exit-poll-filter-wrapper">' +
            '<div class="exit-poll-filter-header">' +
            '<label for="exit-poll-filter-select" class="exit-poll-filter-label">Filter Cohort Analysis</label>' +
            '<span class="exit-poll-dataset-badge">2026 Exit Poll Dataset Active</span>' +
            '</div>' +
            '<div class="exit-poll-custom-select-wrapper">' +
            '<select id="exit-poll-filter-select" class="exit-poll-filter-select" onchange="Election.handleExitPollCohortChange(this.value)">' +
            '<option value="all"' + (filterVal === 'all' ? ' selected' : '') + '>All Voters</option>' +
            '<option value="white"' + (filterVal === 'white' ? ' selected' : '') + '>White Voters</option>' +
            '<option value="black"' + (filterVal === 'black' ? ' selected' : '') + '>Black Voters</option>' +
            '<option value="hispanic"' + (filterVal === 'hispanic' ? ' selected' : '') + '>Hispanic Voters</option>' +
            '<option value="men"' + (filterVal === 'men' ? ' selected' : '') + '>Men Voters</option>' +
            '<option value="women"' + (filterVal === 'women' ? ' selected' : '') + '>Women Voters</option>' +
            '<option value="whitewcollege"' + (filterVal === 'whitewcollege' ? ' selected' : '') + '>White w/College Voters</option>' +
            '<option value="whitenocollege"' + (filterVal === 'whitenocollege' ? ' selected' : '') + '>White no College Voters</option>' +
            '<option value="electionday"' + (filterVal === 'electionday' ? ' selected' : '') + '>Election Day Voters</option>' +
            '<option value="early"' + (filterVal === 'early' ? ' selected' : '') + '>Early Voters</option>' +
            '<option value="age18_29"' + (filterVal === 'age18_29' ? ' selected' : '') + '>18-29 voters</option>' +
            '<option value="age18_44"' + (filterVal === 'age18_44' ? ' selected' : '') + '>18-44 voters</option>' +
            '<option value="age65"' + (filterVal === 'age65' ? ' selected' : '') + '>65+ voters</option>' +
            '</select>' +
            '</div>' +
            '</div>' +
            '<div id="exit-poll-cohort-content">' + cohortHtml + '</div>';

        return '<details class="final-analysis-section" open>' +
            '<summary>Final voter exit poll</summary>' +
            '<div class="final-analysis-copy">' + selectHtml +
            '<p class="final-analysis-footnote">*Race and ethnicity are modeled as exclusive voter cells. Geography, age, education and occupation overlap, so their ballot totals describe each group’s modeled final-voter denominator and must not be added together.</p>' +
            '</div>' +
            '</details>';
    },

    renderExitPollCohortContent: function (cohortId, analysis) {
        var self = this;
        var esc = function (v) { return self.escapeHistoricalText(v); };
        var pct = function (v) { return Number(v || 0).toFixed(1) + '%'; };
        var partyLabel = function (p) { return p === 'D' ? 'Democratic' : p === 'R' ? 'Republican' : p === 'T' ? 'Third-party' : self.getPartyLabel(p); };
        var partyColor = function (p) { return self.getPartyColor(p === 'T' ? gameData.selectedParty : p) || '#9aa4b2'; };

        if (!analysis) return '<p>No analysis data available.</p>';
        var cohorts = typeof EXIT_POLL_COHORTS_2026 !== 'undefined' ? EXIT_POLL_COHORTS_2026 : {};

        function renderTopicBox(title, stats) {
            var box = '<div class="exit-poll-topic-box"><div class="topic-title">' + esc(title) + '</div><div class="topic-stat-row">';
            stats.forEach(function (s) {
                box += '<span class="exit-poll-stat-pill ' + esc(s.cls) + '">' + s.val + '% ' + esc(s.lbl) + '</span>';
            });
            box += '</div></div>';
            return box;
        }

        function renderTopIssues(topIssues) {
            if (!topIssues || !topIssues.length) return '<p>No issue data recorded.</p>';
            var out = '<div class="exit-poll-issue-bars">';
            topIssues.forEach(function (iss) {
                var dShare = Number(iss.dem) || 0;
                var rShare = Number(iss.rep) || 0;
                var oShare = Math.max(0, 100 - dShare - rShare);
                out += '<div class="exit-poll-issue-row">' +
                    '<div class="exit-poll-issue-hdr"><strong>' + esc(iss.name) + '</strong><span>' + iss.share + '% priority</span></div>' +
                    '<div class="exit-poll-split-track" title="Voter Choice: Dem ' + dShare + '%, Rep ' + rShare + '%">' +
                    '<i class="split-d" style="width:' + dShare + '%"></i>' +
                    '<i class="split-o" style="width:' + oShare + '%"></i>' +
                    '<i class="split-r" style="width:' + rShare + '%"></i>' +
                    '</div>' +
                    '<div class="exit-poll-split-lbl"><span class="dem-text">Dem ' + dShare + '%</span><span class="rep-text">Rep ' + rShare + '%</span></div>' +
                    '</div>';
            });
            out += '</div>';
            return out;
        }

        if (cohortId === 'all') {
            var allData = cohorts['all'] || {};
            var html = '<div class="final-exit-intro"><div><span class="final-analysis-eyebrow">FINAL VOTERS ONLY • 2026 EXIT POLL INTEGRATED</span><h3>How each modeled group voted</h3><p>These are final ballot distributions, rebuilt from the completed county count and the electorate model, calibrated against 2026 midterm exit polls. There are no undecided voters.</p></div><span class="final-exit-final-flag">0% undecided</span></div>';

            html += '<div class="exit-poll-cohort-card exit-poll-overview-card">' +
                '<div class="exit-poll-card-header"><div><h4>2026 National Electorate Issue Environment</h4><span>Cross-tabulated exit poll data across all 2026 midterm voters</span></div><span class="exit-poll-badge-outline">All Voters (100%)</span></div>' +
                '<div class="exit-poll-grid-2col">' +
                '<div class="exit-poll-col"><h5 class="exit-poll-subhead">Top Issues Facing the Nation</h5>' + renderTopIssues(allData.topIssues) + '</div>' +
                '<div class="exit-poll-col"><h5 class="exit-poll-subhead">Key Policy & Structural Opinions</h5><div class="exit-poll-sentiments-grid">' +
                renderTopicBox('AI Data Centers (Local Power Grid)', [
                    { cls: 'oppose', lbl: 'Oppose', val: allData.dataCenters ? allData.dataCenters.oppose : 76 },
                    { cls: 'favor', lbl: 'Favor', val: allData.dataCenters ? allData.dataCenters.favor : 23 }
                ]) +
                renderTopicBox('Decision to Enter War in Iran', [
                    { cls: 'wrong', lbl: 'Wrong decision', val: allData.iranWar ? allData.iranWar.wrong : 64 },
                    { cls: 'right', lbl: 'Right decision', val: allData.iranWar ? allData.iranWar.right : 36 }
                ]) +
                renderTopicBox('Tariffs on Foreign Imports', [
                    { cls: 'hurt', lbl: 'Hurt economy', val: allData.tariffs ? allData.tariffs.hurt : 66 },
                    { cls: 'helped', lbl: 'Helped', val: allData.tariffs ? allData.tariffs.helped : 21 },
                    { cls: 'neutral', lbl: 'No diff', val: allData.tariffs ? allData.tariffs.noDiff : 12 }
                ]) +
                renderTopicBox('Abortion Legality', [
                    { cls: 'legal', lbl: 'Legal all/most', val: allData.abortion ? allData.abortion.legal : 64 },
                    { cls: 'illegal', lbl: 'Illegal', val: allData.abortion ? allData.abortion.illegal : 35 }
                ]) +
                renderTopicBox('Congressional Checks on President', [
                    { cls: 'checks', lbl: 'Not enough checks', val: allData.checks ? allData.checks.notEnough : 72 },
                    { cls: 'neutral', lbl: 'Right amount', val: allData.checks ? allData.checks.rightAmount : 19 }
                ]) +
                renderTopicBox('MAHA Public Health Movement', [
                    { cls: 'oppose', lbl: 'Oppose', val: allData.maha ? allData.maha.oppose : 40 },
                    { cls: 'favor', lbl: 'Support', val: allData.maha ? allData.maha.support : 29 },
                    { cls: 'neutral', lbl: 'Unsure', val: allData.maha ? allData.maha.unsure : 31 }
                ]) +
                renderTopicBox('Federal Role in Healthcare', [
                    { cls: 'bigger', lbl: 'Bigger role', val: allData.fedHealthcare ? allData.fedHealthcare.biggerRole : 61 },
                    { cls: 'smaller', lbl: 'Smaller role', val: allData.fedHealthcare ? allData.fedHealthcare.smallerRole : 21 }
                ]) +
                '</div></div>' +
                '</div></div>';

            var exitGroupsByCategory = {};
            analysis.exitGroups.forEach(function (group) {
                if (!exitGroupsByCategory[group.category]) exitGroupsByCategory[group.category] = [];
                exitGroupsByCategory[group.category].push(group);
            });
            var exitCategoryOrder = ['Racial/Ethnic', 'Age', 'Demographic', 'Gender/Orientation', 'Occupational'];
            Object.keys(exitGroupsByCategory).forEach(function (cat) { if (exitCategoryOrder.indexOf(cat) === -1) exitCategoryOrder.push(cat); });

            exitCategoryOrder.forEach(function (category, categoryIndex) {
                var groups = exitGroupsByCategory[category] || [];
                if (!groups.length) return;
                var headingId = 'final-exit-category-' + categoryIndex;
                html += '<section class="final-exit-category-section" aria-labelledby="' + headingId + '"><h3 id="' + headingId + '">' + esc(category) + '</h3><div class="final-exit-column">';
                groups.forEach(function (group) {
                    html += '<article class="final-exit-card"><div class="final-exit-card-header"><div><h4>' + esc(group.name) + '</h4><span>' + pct(group.shareOfCounted) + ' of modeled final voters*</span></div><strong>' + Math.round(group.voters).toLocaleString() + '<small> modeled ballots*</small></strong></div><ol class="final-exit-choice-list">';
                    group.choices.forEach(function (choice) {
                        var color = partyColor(choice.party);
                        var label = choice.name + ' (' + partyLabel(choice.party) + ')';
                        html += '<li><span class="final-exit-choice-label"><strong>' + esc(choice.name) + '</strong><small>' + esc(partyLabel(choice.party)) + '</small></span><span class="final-exit-choice-track" role="progressbar" aria-label="' + esc(label) + ' among ' + esc(group.name) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + choice.share.toFixed(1) + '"><i style="width:' + choice.share.toFixed(2) + '%;background:' + color + '"></i></span><strong class="final-exit-choice-value">' + pct(choice.share) + '</strong></li>';
                    });
                    html += '</ol></article>';
                });
                html += '</div></section>';
            });

            return html;
        }

        var cohortData = cohorts[cohortId] || { name: cohortId, shareOfElectorate: 0, dem: 50, rep: 50 };
        var modeledGroup = analysis.exitGroups.find(function (g) { return g.id === cohortId; }) || {
            name: cohortData.name,
            shareOfCounted: cohortData.shareOfElectorate,
            voters: analysis.totalVotes ? (analysis.totalVotes * (cohortData.shareOfElectorate / 100)) : 0,
            choices: [
                { name: 'Democratic Ticket', party: 'D', share: cohortData.dem },
                { name: 'Republican Ticket', party: 'R', share: cohortData.rep }
            ]
        };

        var html = '<div class="exit-poll-cohort-drilldown">' +
            '<div class="exit-poll-cohort-card exit-poll-hero-card">' +
            '<div class="exit-poll-hero-top">' +
            '<div><span class="final-analysis-eyebrow">COHORT DRILLDOWN</span><h3>' + esc(cohortData.name) + '</h3><p>' + cohortData.shareOfElectorate + '% of national electorate</p></div>' +
            '<div class="exit-poll-hero-stat"><strong>' + Math.round(modeledGroup.voters).toLocaleString() + '</strong><small>modeled scenario ballots (' + pct(modeledGroup.shareOfCounted) + ' of counted)</small></div>' +
            '</div>' +
            '<div class="exit-poll-choices-container">' +
            '<h5 class="exit-poll-subhead">Modeled Candidate Choices in This Scenario</h5>' +
            '<ol class="final-exit-choice-list">';
        modeledGroup.choices.forEach(function (choice) {
            var color = partyColor(choice.party);
            var label = choice.name + ' (' + partyLabel(choice.party) + ')';
            html += '<li><span class="final-exit-choice-label"><strong>' + esc(choice.name) + '</strong><small>' + esc(partyLabel(choice.party)) + '</small></span><span class="final-exit-choice-track" role="progressbar" aria-label="' + esc(label) + ' among ' + esc(cohortData.name) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + choice.share.toFixed(1) + '"><i style="width:' + choice.share.toFixed(2) + '%;background:' + color + '"></i></span><strong class="final-exit-choice-value">' + pct(choice.share) + '</strong></li>';
        });
        html += '</ol></div>' +
            '<div class="exit-poll-benchmark-box">' +
            '<h5 class="exit-poll-subhead">2026 Midterm Exit Poll Baseline Comparison</h5>' +
            '<div class="exit-poll-benchmark-grid">' +
            '<div class="exit-poll-bench-col dem"><span>2026 Exit Poll Democratic</span><strong>' + cohortData.dem.toFixed(1) + '%</strong></div>' +
            '<div class="exit-poll-bench-col rep"><span>2026 Exit Poll Republican</span><strong>' + cohortData.rep.toFixed(1) + '%</strong></div>' +
            '<div class="exit-poll-bench-col net"><span>2026 Margin</span><strong>' + (cohortData.dem >= cohortData.rep ? 'D+' : 'R+') + Math.abs(cohortData.dem - cohortData.rep).toFixed(1) + '</strong></div>' +
            '</div>' +
            '</div>' +
            '</div>';

        html += '<div class="exit-poll-cohort-card exit-poll-policy-card">' +
            '<div class="exit-poll-card-header"><div><h4>Policy Priorities & Attitudes: ' + esc(cohortData.name) + '</h4><span>Specific cross-tabulation findings from the 2026 midterm exit polls</span></div></div>' +
            '<div class="exit-poll-grid-2col">' +
            '<div class="exit-poll-col"><h5 class="exit-poll-subhead">Top Issues Facing the Nation</h5>' + renderTopIssues(cohortData.topIssues) + '</div>' +
            '<div class="exit-poll-col"><h5 class="exit-poll-subhead">Policy Positions & Sentiment</h5><div class="exit-poll-sentiments-grid">' +
            renderTopicBox('AI Data Centers (Local Power Grid)', [
                { cls: 'oppose', lbl: 'Oppose', val: cohortData.dataCenters ? cohortData.dataCenters.oppose : 76 },
                { cls: 'favor', lbl: 'Favor', val: cohortData.dataCenters ? cohortData.dataCenters.favor : 23 }
            ]) +
            renderTopicBox('Decision to Enter War in Iran', [
                { cls: 'wrong', lbl: 'Wrong decision', val: cohortData.iranWar ? cohortData.iranWar.wrong : 64 },
                { cls: 'right', lbl: 'Right decision', val: cohortData.iranWar ? cohortData.iranWar.right : 36 }
            ]) +
            renderTopicBox('Tariffs on Foreign Imports', [
                { cls: 'hurt', lbl: 'Hurt economy', val: cohortData.tariffs ? cohortData.tariffs.hurt : 66 },
                { cls: 'helped', lbl: 'Helped', val: cohortData.tariffs ? cohortData.tariffs.helped : 21 },
                { cls: 'neutral', lbl: 'No diff', val: cohortData.tariffs ? cohortData.tariffs.noDiff : 12 }
            ]) +
            renderTopicBox('Abortion Legality', [
                { cls: 'legal', lbl: 'Legal all/most', val: cohortData.abortion ? cohortData.abortion.legal : 64 },
                { cls: 'illegal', lbl: 'Illegal', val: cohortData.abortion ? cohortData.abortion.illegal : 35 }
            ]) +
            renderTopicBox('Congressional Checks on President', [
                { cls: 'checks', lbl: 'Not enough checks', val: cohortData.checks ? cohortData.checks.notEnough : 72 },
                { cls: 'neutral', lbl: 'Right amount', val: cohortData.checks ? cohortData.checks.rightAmount : 19 }
            ]) +
            renderTopicBox('MAHA Public Health Movement', [
                { cls: 'oppose', lbl: 'Oppose', val: cohortData.maha ? cohortData.maha.oppose : 40 },
                { cls: 'favor', lbl: 'Support', val: cohortData.maha ? cohortData.maha.support : 29 },
                { cls: 'neutral', lbl: 'Unsure', val: cohortData.maha ? cohortData.maha.unsure : 31 }
            ]) +
            renderTopicBox('Federal Role in Healthcare', [
                { cls: 'bigger', lbl: 'Bigger role', val: cohortData.fedHealthcare ? cohortData.fedHealthcare.biggerRole : 61 },
                { cls: 'smaller', lbl: 'Smaller role', val: cohortData.fedHealthcare ? cohortData.fedHealthcare.smallerRole : 21 }
            ]) +
            '</div></div>' +
            '</div>' +
            '</div></div>';

        return html;
    },

    handleExitPollCohortChange: function (cohortId) {
        this.currentExitPollFilter = cohortId;
        var container = document.getElementById('exit-poll-cohort-content');
        if (container && this.latestAnalysisData) {
            container.innerHTML = this.renderExitPollCohortContent(cohortId, this.latestAnalysisData);
        }
    },

    exitAnalysisMode: function () {
        if (!this.analysisMode) return;
        this.analysisMode = false;
        this.paused = this.preAnalysisPaused;
        var pauseBtn = document.getElementById('btn-pause');
        if (pauseBtn) pauseBtn.innerText = this.paused ? '▶️' : '⏸️';
        var screen = document.getElementById('election-screen');
        if (screen) screen.classList.remove('analysis-mode');
        var controls = document.getElementById('analysis-controls');
        if (controls) controls.classList.add('hidden');
        var analysisBtn = document.getElementById('analysis-open-btn');
        if (analysisBtn && this.allVotesCounted) analysisBtn.classList.remove('hidden');
        var banner = document.querySelector('.election-banner');
        if (banner) banner.innerText = 'ELECTION NIGHT IN AMERICA';

        this.setMapMode(this.preAnalysisMapMode || 'leader');
    },

    setAnalysisYear: function (yearValue) {
        var year = parseInt(yearValue, 10);
        if (!year) return;
        this.selectedShiftYear = year;
        var select = document.getElementById('analysis-year-select');
        if (select && select.value !== String(year)) {
            select.value = String(year);
        }
        if (this.analysisMode && this.mapMode !== 'shiftHistorical') {
            this.setMapMode('shiftHistorical');
        }
        this.refreshCurrentMapView();
    },

    skipToEnd: function () {
        if (this.animationFrameId) {
            var cancelAnim = (typeof window !== 'undefined' && window.cancelAnimationFrame) ? window.cancelAnimationFrame.bind(window) : clearTimeout;
            cancelAnim(this.animationFrameId);
            this.animationFrameId = null;
        }
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
        // Instantly complete all vote counting at county level
        if (typeof Counties !== 'undefined' && Counties.countyData) {
            for (var fips in Counties.countyData) {
                var county = Counties.countyData[fips];
                county.reportedPct = 100;
                county._lastReportedPct = 100;

                // Calculate final county votes with turnout
                if (county.v) {
                    county.reportedVotes = county.reportedVotes || {};
                    var undecidedPct = county.undecided || 0;
                    // On Election Day, undecided voters proportionally break for candidates or stay home according to base turnout. 
                    // Multiplying by (100-undecidedPct)/100 incorrectly deletes them from the voting pool entirely.
                    var decidedMultiplier = 1.0;

                    if (!county.marginOfError) {
                        county.marginOfError = (Math.random() - 0.5) * 4; // ±2%
                    }
                    var errorFactor = 1.0 + (county.marginOfError / 100);
                    county.reportedVotes = this.calculateCountyReportedVotes(county, 1, decidedMultiplier, errorFactor);
                }
                if (!county.called) {
                    var countyCall = this.canCallCountyMathematically(county);
                    if (countyCall.canCall) {
                        county.called = true;
                        county.calledFor = countyCall.calledFor;
                    }
                }
            }
        }

        // Aggregate county votes to states
        for (var code in gameData.states) {
            this.aggregateCountyVotes(code);

            var s = gameData.states[code];

            // Call the state if not already called
            if (!s.called) {
                var allocationResult = (typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation)
                    ? Counties.calculateStateElectoralAllocation(code, { useReportedVotes: true }) : null;
                s.called = true;
                s.calledFor = allocationResult && allocationResult.calledFor ? allocationResult.calledFor : this.getStateWinner(s);
                this.awardEV(s, allocationResult ? allocationResult.allocation : null);
                this.stateCallAllocations[code] = allocationResult ? allocationResult.allocation : null;
            }
        }
        this.updateNationalPopularVote();

        // Advance time to end
        this.time = 26;

        // Update display and show final results
        this.updateDisplay();
        this.colorElectionMap();

        // Mark all votes as counted and show results
        if (!this.allVotesCounted) {
            this.allVotesCounted = true;
            this.showFinalResults();
        }
    },

    // ─── Tooltip helpers ────────────────────────────────────────────────────────

    showMapTooltip: function (e, code, isUpdate) {
        var s = gameData.states[code];
        if (!s) return;
        var tooltip = document.getElementById('map-tooltip');
        if (!tooltip) return;

        if (!isUpdate) {
            this.hoveredTooltip = { type: 'state', code: code, clientX: e.clientX, clientY: e.clientY };
        }

        if (this.isShiftMapMode()) {
            var shiftYear = this.getActiveShiftYear();
            var shift = this.computeStateShiftForYear(code, shiftYear);
            var shiftLabel = this.getShiftLabelHtml(shift);
            tooltip.innerHTML = '<strong>' + s.name + '</strong><br>' + shiftLabel + '<br><span style="color:#888">Shift vs ' + shiftYear + '</span>';
            tooltip.style.display = 'block';
            tooltip.style.left = (e.clientX + 15) + 'px';
            tooltip.style.top = (e.clientY - 10) + 'px';
            return;
        }

        var stateLeaderData = this.getVoteLeaderData(s.reportedVotes);

        var leaderText;
        if (s.reportedPct === 0) {
            leaderText = this.unreportedLabel(s, code);
        } else if (s.called || s.reportedPct >= 100) {
            var tooltipWinner = s.reportedPct >= 100 ? stateLeaderData.leader : s.calledFor;
            leaderText = '✓ ' + Utils.getCandidateLastName(tooltipWinner) + ' +' + Math.abs(stateLeaderData.marginPct).toFixed(1);
        } else {
            leaderText = Utils.getCandidateLastName(stateLeaderData.leader) + ' +' + Math.abs(stateLeaderData.marginPct).toFixed(1);
        }

        if (s.reportedPct > 0) { var leaderParty = (s.called && s.reportedPct < 100) ? s.calledFor : stateLeaderData.leader; leaderText = '<span style="color:' + this.getPartyColor(leaderParty) + '">' + leaderText + '</span>'; }
        tooltip.innerHTML = '<strong>' + s.name + '</strong><br>' + leaderText + '<br><span style="color:#888">' + Math.floor(s.reportedPct) + '% reporting</span>';
        tooltip.style.display = 'block';
        tooltip.style.left = (e.clientX + 15) + 'px';
        tooltip.style.top = (e.clientY - 10) + 'px';
    },

    showCountyMapTooltip: function (e, fips, isUpdate) {
        var county = Counties.countyData[fips];
        if (!county) return;
        var tooltip = document.getElementById('map-tooltip');
        if (!tooltip) return;

        if (!isUpdate) {
            this.hoveredTooltip = { type: 'county', code: fips, clientX: e.clientX, clientY: e.clientY };
        }

        if (this.isShiftMapMode()) {
            var shiftYear = this.getActiveShiftYear();
            var shift = this.computeCountyShiftForYear(fips, shiftYear);
            var shiftLabel = this.getShiftLabelHtml(shift);
            tooltip.innerHTML = '<strong>' + (county.n || 'County') + '</strong><br>' + shiftLabel + '<br><span style="color:#888">Shift vs ' + shiftYear + '</span>';
            tooltip.style.display = 'block';
            tooltip.style.left = (e.clientX + 15) + 'px';
            tooltip.style.top = (e.clientY - 10) + 'px';
            return;
        }

        var countyLeaderData = this.getVoteLeaderData(county.reportedVotes || {});

        var leaderText;
        if (this.mapMode === 'projected') {
            if (county.called || county.reportedPct >= 100) {
                var countyTooltipWinner = county.reportedPct >= 100 ? countyLeaderData.leader : county.calledFor;
                leaderText = '✓ ' + Utils.getCandidateLastName(countyTooltipWinner) + ' +' + Math.abs(countyLeaderData.marginPct).toFixed(1);
            } else if (!county.reportedPct || county.reportedPct === 0) {
                leaderText = this.unreportedLabel(county);
            } else if (county.reportedPct >= 100) {
                leaderText = 'Too close to call';
            } else {
                leaderText = Math.floor(county.reportedPct) + '% reporting — counting';
            }
        } else if (!county.reportedPct || county.reportedPct === 0) {
            leaderText = this.unreportedLabel(county);
        } else {
            leaderText = Utils.getCandidateLastName(countyLeaderData.leader) + ' +' + Math.abs(countyLeaderData.marginPct).toFixed(1);
        }

        if (county.reportedPct > 0 && (this.mapMode !== 'projected' || county.called || county.reportedPct >= 100)) { var leaderParty = (county.called && county.reportedPct < 100) ? county.calledFor : countyLeaderData.leader; leaderText = '<span style="color:' + this.getPartyColor(leaderParty) + '">' + leaderText + '</span>'; }
        tooltip.innerHTML = '<strong>' + (county.n || 'County') + '</strong><br>' + leaderText + '<br><span style="color:#888">' + Math.floor(county.reportedPct || 0) + '% reporting</span>';
        tooltip.style.display = 'block';
        tooltip.style.left = (e.clientX + 15) + 'px';
        tooltip.style.top = (e.clientY - 10) + 'px';
    },

    showDistrictTooltip: function (e, stateCode, districtName) {
        var s = gameData.states[stateCode];
        if (!s) return;
        var tooltip = document.getElementById('map-tooltip');
        if (!tooltip) return;

        this.hoveredTooltip = {
            type: 'district', code: stateCode, district: districtName,
            clientX: e.clientX, clientY: e.clientY
        };

        var distFullName = districtName;
        if (districtName.startsWith('NE-')) {
            distFullName = 'Nebraska - ' + districtName.replace('NE-', '') + (districtName === 'NE-1' ? 'st' : (districtName === 'NE-2' ? 'nd' : 'rd')) + ' District';
        } else if (districtName.startsWith('ME-')) {
            distFullName = 'Maine - ' + districtName.replace('ME-', '') + (districtName === 'ME-1' ? 'st' : 'nd') + ' District';
        }

        if (this.isShiftMapMode()) {
            var shiftYear = this.getActiveShiftYear();
            var shift = this.computeDistrictShiftForYear(districtName, shiftYear);
            var shiftLabel = this.getShiftLabelHtml(shift);
            tooltip.innerHTML = '<strong>' + distFullName + '</strong><br>' + shiftLabel + '<br><span style="color:#888">Shift vs ' + shiftYear + '</span>';
            tooltip.style.display = 'block';
            tooltip.style.left = (e.clientX + 15) + 'px';
            tooltip.style.top = (e.clientY - 10) + 'px';
            return;
        }

        var split = (typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation)
            ? Counties.calculateStateElectoralAllocation(stateCode, { useReportedVotes: true })
            : null;
        var dres = null;
        if (split && split.districtResults) {
            for (var i = 0; i < split.districtResults.length; i++) {
                if (split.districtResults[i].district === districtName) {
                    dres = split.districtResults[i];
                    break;
                }
            }
        }

        var leaderText = 'POLLS STILL OPEN';
        var reportingPct = Math.floor(s.reportedPct || 0);

        if (dres) {
            var totalDistVotes = 0;
            for (var p in dres.votes) totalDistVotes += dres.votes[p];
            if (reportingPct > 0 && totalDistVotes > 0) {
                var sortedParties = Object.keys(dres.votes).sort(function (a, b) { return dres.votes[b] - dres.votes[a]; });
                var p1 = sortedParties[0] || 'D';
                var p2 = sortedParties[1];
                var marginPct = ((dres.votes[p1] - (dres.votes[p2] || 0)) / totalDistVotes) * 100;
                var candName = this.getCandidateNameForParty(p1);
                var partyColor = this.getPartyColor(p1);

                if (s.called || reportingPct >= 100) {
                    leaderText = '<span style="color:' + partyColor + '">✓ ' + candName + ' +' + Math.abs(marginPct).toFixed(1) + '</span>';
                } else {
                    leaderText = '<span style="color:' + partyColor + '">' + candName + ' leading +' + Math.abs(marginPct).toFixed(1) + '</span>';
                }
            }
        }

        tooltip.innerHTML = '<strong>' + distFullName + '</strong><br>' + leaderText + '<br><span style="color:#888">' + reportingPct + '% reporting</span>';
        tooltip.style.display = 'block';
        tooltip.style.left = (e.clientX + 15) + 'px';
        tooltip.style.top = (e.clientY - 10) + 'px';
    },

    hideMapTooltip: function () {
        this.hoveredTooltip = null;
        var tooltip = document.getElementById('map-tooltip');
        if (tooltip) tooltip.style.display = 'none';
    },

    updateHoveredTooltip: function () {
        if (!this.hoveredTooltip) return;
        var ht = this.hoveredTooltip;
        var e = { clientX: ht.clientX, clientY: ht.clientY };
        if (ht.type === 'state') {
            this.showMapTooltip(e, ht.code, true);
        } else if (ht.type === 'county') {
            this.showCountyMapTooltip(e, ht.code, true);
        } else if (ht.type === 'district') {
            this.showDistrictTooltip(e, ht.code, ht.district);
        }
    },

    // ─── Historical shift helpers ───────────────────────────────────────────────

    parseCsvLine: function (line) {
        var result = [];
        var current = '';
        var inQuotes = false;
        for (var i = 0; i < line.length; i++) {
            var char = line.charAt(i);
            if (char === '"') {
                if (inQuotes && line.charAt(i + 1) === '"') {
                    current += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (char === ',' && !inQuotes) {
                result.push(current);
                current = '';
            } else {
                current += char;
            }
        }
        result.push(current);
        return result;
    },

    normalizeFipsCode: function (rawFips) {
        var cleaned = (rawFips || '').replace(/"/g, '').trim();
        if (!cleaned) return '';
        var parsed = parseInt(cleaned, 10);
        if (isNaN(parsed)) return '';
        return String(parsed).padStart(5, '0');
    },

    addHistoricalYear: function (year) {
        if (!year) return;
        if (this.historicalYears.indexOf(year) === -1) {
            this.historicalYears.push(year);
            this.historicalYears.sort(function (a, b) { return b - a; });
        }
    },

    populateAnalysisYearSelect: function () {
        var select = document.getElementById('analysis-year-select');
        if (!select) return;
        select.innerHTML = '';
        if (!this.historicalYears.length) {
            var loadingOption = document.createElement('option');
            loadingOption.value = '';
            loadingOption.text = 'Loading...';
            select.appendChild(loadingOption);
            select.disabled = true;
            return;
        }
        select.disabled = false;
        for (var i = 0; i < this.historicalYears.length; i++) {
            var year = this.historicalYears[i];
            var option = document.createElement('option');
            option.value = year;
            option.text = String(year);
            select.appendChild(option);
        }
        if (this.historicalYears.indexOf(this.selectedShiftYear) === -1) {
            this.selectedShiftYear = this.historicalYears[0];
        }
        select.value = String(this.selectedShiftYear);
        if (this.analysisMode && this.isShiftMapMode()) {
            this.setAnalysisYear(this.selectedShiftYear);
        }
    },

    getActiveShiftYear: function () {
        if (this.mapMode === 'shift2024') return 2024;
        return this.selectedShiftYear || 2024;
    },

    isShiftMapMode: function () {
        return this.mapMode === 'shift2024' || this.mapMode === 'shiftHistorical';
    },

    historicalElections: null,
    historicalMargins: {},
    historicalVotes: {},
    historicalStateVotes: {},
    historicalDistrictVotes: {},
    historicalNationalVotes: {},
    countyWinners2024: {},
    data2024: {},

    getHistoricalRecord: function (targetId, year) {
        var activeYear = year || this.getActiveShiftYear();
        var yrData = this.historicalElections && this.historicalElections[String(activeYear)];
        if (!yrData || !targetId) return null;
        var record = null;
        if (/^(ME|NE)-\d$/.test(targetId)) record = yrData.districts && yrData.districts[targetId];
        else if (targetId.length === 2) record = yrData.states && yrData.states[targetId];
        var fips = String(targetId).padStart(5, '0');
        if (!record) record = yrData.counties && yrData.counties[fips];
        if (record && !record.candidates && record.c) {
            var self = this;
            record.candidates = record.c.map(function (pair) {
                var meta = Object.assign({}, self.historicalCandidateMeta[pair[0]] || { name: pair[0], party: 'I', partyLabel: 'Other', img: 'images/scenario.jpg' });
                var yearPortraits = self.historicalPortraits[String(activeYear)] || {};
                if (yearPortraits[pair[0]]) meta.img = yearPortraits[pair[0]];
                return Object.assign({}, meta, { votes: pair[1], pct: record.tot ? (pair[1] / record.tot) * 100 : 0 });
            });
        }
        return record;
    },

    escapeHistoricalText: function (value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    },

    shouldShowHistoricalBoundaryInfo: function (targetId, year) {
        if (!targetId || year > 2020) return false;
        if (/^(ME|NE)(-\d)?$/.test(targetId)) return true;
        var fips = String(targetId).padStart(5, '0');
        var county = typeof Counties !== 'undefined' && Counties.countyData ? Counties.countyData[fips] : null;
        var stateCode = county && (county.s || county.stateCode);
        return stateCode === 'ME' || stateCode === 'NE' || fips.substring(0, 2) === '23' || fips.substring(0, 2) === '31';
    },

    buildHistoricalComparisonPanel: function (targetId) {
        if (!this.analysisMode || !this.historicalDataLoaded || !targetId) return '';
        var year = this.getActiveShiftYear();
        var record = this.getHistoricalRecord(targetId, year);
        var estimated = !!(record && record.estimated);
        var html = '<div class="historical-comparison"><div class="historical-comparison-heading">';
        html += '<span class="historical-comparison-title"><i class="fa-solid fa-clock-rotate-left"></i> ' + year + (estimated ? ' ESTIMATED RESULT' : ' OFFICIAL RESULT');
        if (this.shouldShowHistoricalBoundaryInfo(targetId, year)) {
            html += '<span class="historical-boundary-info" tabindex="0" aria-label="Congressional district boundary note"><i class="fa-solid fa-circle-info"></i>' +
                '<span class="historical-boundary-tooltip" role="tooltip">Congressional district boundaries have changed since this election. Historical district results use the simulator\'s current district borders for consistent comparison.</span></span>';
        }
        html += '</span>';
        html += '</div>';
        if (estimated && record.sourceNote) {
            html += '<div class="historical-comparison-note">' + this.escapeHistoricalText(record.sourceNote) + '</div>';
        }
        if (!record || (!record.candidates || !record.candidates.length) && record.m === undefined) {
            return html + '<div class="historical-comparison-empty">No compatible historical return is available for this area.</div></div>';
        }
        if (!record.candidates || !record.candidates.length) {
            var marginLabel = record.m > 0 ? 'D+' + record.m.toFixed(1) : record.m < 0 ? 'R+' + Math.abs(record.m).toFixed(1) : 'Tie';
            return html + '<div class="historical-comparison-note">Charted presidential margin: <strong>' + marginLabel + '</strong></div></div>';
        }
        html += '<div class="elec-cpl-list historical-candidate-list">';
        for (var i = 0; i < record.candidates.length; i++) {
            var candidate = record.candidates[i];
            var color = this.getPartyColor(candidate.party) || '#888';
            var rawName = String(candidate.name || 'Other Candidates');
            var isOther = /other candidates?/i.test(rawName);
            var displayName = isOther ? 'Other Candidates' : rawName + ' (' + (candidate.party || 'I') + (candidate.homeState ? '-' + candidate.homeState : '') + ')';
            html += '<div class="elec-cpl-row">';
            html += '<img class="elec-cpl-avatar" src="' + this.escapeHistoricalText(candidate.img || 'images/scenario.jpg') +
                '" onerror="this.src=\'images/scenario.jpg\'" alt="" style="border-color:' + color + ';">';
            html += '<div class="elec-cpl-info"><div class="elec-cpl-name">' + this.escapeHistoricalText(displayName) + '</div>';
            html += '<div class="elec-cpl-bar-wrap"><div class="elec-cpl-bar" style="width:' + Math.max(0.5, candidate.pct || 0).toFixed(1) + '%;background:' + color + ';"></div></div></div>';
            html += '<div class="elec-cpl-right"><span class="elec-cpl-pct" style="color:' + color + ';">' + (candidate.pct || 0).toFixed(1) + '%</span>';
            html += '<span class="elec-cpl-votes">' + (candidate.votes || 0).toLocaleString() + '</span></div></div>';
        }
        html += '</div>';
        html += '<div class="elec-total-votes">' + (record.tot || 0).toLocaleString() + ' votes</div>';
        return html + '</div>';
    },

    getHistoricalMargin: function (year, fips) {
        var yearData = this.historicalMargins[year];
        if (!yearData) return null;
        var fips5 = String(fips || '').padStart(5, '0');
        if (!fips5 || yearData[fips5] === undefined) return null;
        return yearData[fips5];
    },

    getHistoricalVotePct: function (year, targetId, party) {
        if (!this.historicalElections || !this.historicalElections[String(year)]) return null;
        var yrData = this.historicalElections[String(year)];

        if (targetId === 'USA') {
            if (!yrData.national) return null;
            if (party === 'D') return yrData.national.pd;
            if (party === 'R') return yrData.national.pr;
            return yrData.national.tot && yrData.national.votes ? ((yrData.national.votes[party] || 0) / yrData.national.tot) * 100 : null;
        }

        // Congressional District (NE-1, NE-2, NE-3, ME-1, ME-2)
        if (yrData.districts && yrData.districts[targetId]) {
            var dRec = yrData.districts[targetId];
            if (party === 'D') return dRec.pd;
            if (party === 'R') return dRec.pr;
            return dRec.tot && dRec.votes ? ((dRec.votes[party] || 0) / dRec.tot) * 100 : null;
        }

        // State Code (e.g. 'PA', 'MO')
        if (targetId && targetId.length === 2 && yrData.states && yrData.states[targetId]) {
            var sRec = yrData.states[targetId];
            if (party === 'D') return sRec.pd;
            if (party === 'R') return sRec.pr;
            return sRec.tot && sRec.votes ? ((sRec.votes[party] || 0) / sRec.tot) * 100 : null;
        }
        // County FIPS
        var fips5 = String(targetId || '').padStart(5, '0');
        if (yrData.counties && yrData.counties[fips5]) {
            var cRec = yrData.counties[fips5];
            if (party === 'D') return cRec.pd;
            if (party === 'R') return cRec.pr;
            return cRec.tot && cRec.votes ? ((cRec.votes[party] || 0) / cRec.tot) * 100 : null;
        }

        return null;
    },

    getCandidateNameForParty: function (party) {
        if (party === gameData.selectedParty && gameData.candidate) {
            return gameData.candidate.name;
        }
        if (party === 'D' && gameData.demTicket && gameData.demTicket.pres) {
            return gameData.demTicket.pres.name;
        }
        if (party === 'R' && gameData.repTicket && gameData.repTicket.pres) {
            return gameData.repTicket.pres.name;
        }
        if (gameData.thirdTickets && gameData.thirdTickets[party] && gameData.thirdTickets[party].pres) return gameData.thirdTickets[party].pres.name;
        return this.getPartyLabel(party);
    },

    getShiftLabelHtml: function (shift) {
        if (shift === null || shift === undefined || !isFinite(shift)) {
            return '<span style="color:#888888">NO DATA</span>';
        }
        var absShift = Math.abs(shift);
        if (absShift < 0.05) {
            return '<span style="color:#cccccc">EVEN</span>';
        }
        var party = shift > 0 ? 'D' : 'R';
        var color = this.getPartyColor(party);
        var candidateName = this.getCandidateNameForParty(party);
        return '<span style="color:' + color + '; font-weight: bold;">' + candidateName + ' +' + absShift.toFixed(1) + '</span>';
    },

    // Load 2000-2024 unified historical presidential results
    loadHistoricalData: function () {
        if (this.historicalDataLoaded || this.historicalDataLoading) return;
        this.historicalDataLoading = true;
        var self = this;
        var xhr = new XMLHttpRequest();
        xhr.open('GET', 'counties/historical_elections.json', true);
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4 && xhr.status === 200) {
                try {
                    var parsed = JSON.parse(xhr.responseText);
                    var officialXhr = new XMLHttpRequest();
                    officialXhr.open('GET', 'counties/historical_statewide.json', true);
                    officialXhr.onreadystatechange = function () {
                        if (officialXhr.readyState !== 4) return;
                        if (officialXhr.status === 200) {
                            try {
                                var official = JSON.parse(officialXhr.responseText);
                                parsed.candidates = Object.assign({}, parsed.candidates || {}, official.candidates || {});
                                var officialData = official.data || {};
                                for (var year in officialData) {
                                    if (!parsed.data[year]) parsed.data[year] = { counties: {} };
                                    parsed.data[year].states = officialData[year].states || {};
                                    parsed.data[year].districts = officialData[year].districts || {};
                                    parsed.data[year].national = officialData[year].national || {};
                                }
                            } catch (officialError) {
                                console.error('Failed to parse official statewide historical data:', officialError);
                            }
                        } else {
                            console.warn('⚠️ Failed to load official statewide historical results; using county-derived fallback totals.');
                        }
                        self.installHistoricalData(parsed);
                    };
                    officialXhr.send();
                } catch (e) {
                    self.historicalDataLoading = false;
                    console.error('Failed to parse historical elections data:', e);
                }
            } else if (xhr.readyState === 4) {
                self.historicalDataLoading = false;
                console.warn('⚠️ Failed to load historical elections json.');
            }
        };
        xhr.send();
    },

    installHistoricalData: function (parsed) {
        this.historicalElections = parsed.data || {};
        this.historicalCandidateMeta = parsed.candidates || {};
        this.historicalYears = parsed.years || [2000, 2004, 2008, 2012, 2016, 2020, 2024];
        this.historicalYears.sort(function (a, b) { return b - a; });
        this.historicalMargins = {};
        this.historicalVotes = {};
        this.historicalStateVotes = {};
        this.historicalDistrictVotes = {};
        this.historicalNationalVotes = {};
        this.countyWinners2024 = {};
        for (var y = 0; y < this.historicalYears.length; y++) {
            var yr = this.historicalYears[y];
            var yrData = this.historicalElections[String(yr)];
            if (!yrData) continue;
            this.historicalMargins[yr] = {};
            this.historicalVotes[yr] = {};
            for (var fips in yrData.counties) {
                var cRec = yrData.counties[fips];
                this.historicalMargins[yr][fips] = cRec.m;
                this.historicalVotes[yr][fips] = { 'D': cRec.pd, 'R': cRec.pr, 'total': cRec.tot, 'd': cRec.d, 'r': cRec.r };
                if (yr === 2024) {
                    if (cRec.m > 0) this.countyWinners2024[fips] = 'D';
                    else if (cRec.m < 0) this.countyWinners2024[fips] = 'R';
                    else this.countyWinners2024[fips] = 'T';
                }
            }
            this.historicalStateVotes[yr] = yrData.states || {};
            this.historicalDistrictVotes[yr] = yrData.districts || {};
            this.historicalNationalVotes[yr] = yrData.national || {};
        }
        this.data2024 = this.historicalMargins[2024] || {};
        this.historicalDataLoading = false;
        this.historicalDataLoaded = true;
        console.log('✓ Historical election data loaded: ' + this.historicalYears.length + ' cycles (2000-2024)');
        this.populateAnalysisYearSelect();
        var shift24Btn = document.getElementById('mode-shift2024');
        if (shift24Btn && this.allVotesCounted) shift24Btn.classList.remove('hidden');
        // A player can use the instant-count control before the local
        // historical file finishes loading. Rebuild the open results review
        // once the 2024 county/state reference is available so flip counts do
        // not depend on network timing.
        var finalOverlay = document.getElementById('final-results-overlay');
        if (this.allVotesCounted && finalOverlay && !finalOverlay.classList.contains('hidden')) {
            this.showFinalResults();
        }
        if (this.analysisMode && this.isShiftMapMode()) {
            this.colorElectionMap();
            if (gameData.electionCountyViewState) this.updateCountyElectionColors();
            this.refreshCurrentMapView();
        }
    },

    load2024Data: function () {
        if (!this.historicalDataLoaded) {
            this.loadHistoricalData();
        }
    },

    // Compute current-election margin vs 2024 for a county (positive = D shift)
    computeCountyShift: function (fips) {
        return this.computeCountyShiftForYear(fips, 2024);
    },

    // State shift from 2024
    computeStateShift: function (stateCode) {
        return this.computeStateShiftForYear(stateCode, 2024);
    },

    // Compute current-election margin vs selected historical year for a county
    computeCountyShiftForYear: function (fips, year) {
        var fips5 = String(fips || '').padStart(5, '0');
        if (this.allVotesCounted && this.shiftCountyCache[year] && this.shiftCountyCache[year].hasOwnProperty(fips5)) {
            return this.shiftCountyCache[year][fips5];
        }
        var margin = this.getHistoricalMargin(year, fips5);
        if (margin === null || margin === undefined) return null;
        var county = (typeof Counties !== 'undefined' && Counties.countyData) ? Counties.countyData[fips] : null;
        if (!county || !county.reportedVotes) return null;
        var rVotes = county.reportedVotes;
        var total = (rVotes.D || 0) + (rVotes.R || 0) + (rVotes.G || 0) + (rVotes.L || 0) + (rVotes.I || 0) + (rVotes.PSL || 0);
        if (total <= 0) return null;
        var curMargin = (((rVotes.D || 0) - (rVotes.R || 0)) / total) * 100;
        var shift = curMargin - margin;
        if (this.allVotesCounted) {
            if (!this.shiftCountyCache[year]) this.shiftCountyCache[year] = {};
            this.shiftCountyCache[year][fips5] = shift;
        }
        return shift;
    },

    // State shift from selected historical year
    computeStateShiftForYear: function (stateCode, year) {
        if (this.allVotesCounted && this.shiftStateCache[year] && this.shiftStateCache[year].hasOwnProperty(stateCode)) {
            return this.shiftStateCache[year][stateCode];
        }
        var s = gameData.states[stateCode];
        if (!s || !s.reportedVotes) return null;
        var yrData = (this.historicalElections && this.historicalElections[String(year)]) ? this.historicalElections[String(year)] : null;
        if (!yrData || !yrData.states || !yrData.states[stateCode]) return null;

        var rVotes = s.reportedVotes;
        var total = (rVotes.D || 0) + (rVotes.R || 0) + (rVotes.G || 0) + (rVotes.L || 0) + (rVotes.I || 0) + (rVotes.PSL || 0);
        if (total <= 0) return null;

        var curMargin = (((rVotes.D || 0) - (rVotes.R || 0)) / total) * 100;
        var histMargin = yrData.states[stateCode].m;
        var stateShift = curMargin - histMargin;

        if (this.allVotesCounted) {
            if (!this.shiftStateCache[year]) this.shiftStateCache[year] = {};
            this.shiftStateCache[year][stateCode] = stateShift;
        }
        return stateShift;
    },

    computeDistrictShiftForYear: function (districtName, year) {
        var yrData = (this.historicalElections && this.historicalElections[String(year)]) ? this.historicalElections[String(year)] : null;
        if (!yrData || !yrData.districts || !yrData.districts[districtName]) return null;

        var stateCode = districtName.startsWith('NE-') ? 'NE' : (districtName.startsWith('ME-') ? 'ME' : null);
        if (!stateCode) return null;

        var split = (typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation)
            ? Counties.calculateStateElectoralAllocation(stateCode, { useReportedVotes: true })
            : null;
        if (!split || !split.districtResults) return null;

        var dres = null;
        for (var i = 0; i < split.districtResults.length; i++) {
            if (split.districtResults[i].district === districtName) {
                dres = split.districtResults[i];
                break;
            }
        }
        if (!dres) return null;

        var totalDistVotes = 0;
        for (var p in dres.votes) totalDistVotes += dres.votes[p];
        if (totalDistVotes <= 0) return null;

        var curMargin = (((dres.votes.D || 0) - (dres.votes.R || 0)) / totalDistVotes) * 100;
        var histMargin = yrData.districts[districtName].m;
        return curMargin - histMargin;
    },

    computeNationalShiftForYear: function (year) {
        var yrData = (this.historicalElections && this.historicalElections[String(year)]) ? this.historicalElections[String(year)] : null;
        if (!yrData || !yrData.national) return null;

        var rVotes = this.nationalPopularVotes || { D: 0, R: 0, G: 0, L: 0, I: 0, PSL: 0 };
        var total = (rVotes.D || 0) + (rVotes.R || 0) + (rVotes.G || 0) + (rVotes.L || 0) + (rVotes.I || 0) + (rVotes.PSL || 0);
        if (total <= 0) return null;

        var curMargin = (((rVotes.D || 0) - (rVotes.R || 0)) / total) * 100;
        var histMargin = yrData.national.m;
        return curMargin - histMargin;
    },

    // ─── Integrated county view (no modal overlay) ───────────────────────────

    openCountyView: function (stateCode) {
        var self = this;
        gameData.electionCountyViewState = stateCode;
        gameData.electionSelectedCounty = null;

        var nationalWrapper = document.getElementById('election-map-wrapper');
        var cvWrapper = document.getElementById('election-county-view-wrapper');
        if (nationalWrapper) nationalWrapper.classList.add('hidden');
        if (cvWrapper) {
            cvWrapper.classList.remove('hidden');
            cvWrapper.onclick = function (ev) {
                var path = ev.target && ev.target.tagName === 'path' ? ev.target : null;
                if (path && path.id && path.id.charAt(0) === 'c') return;
                if (ev.target && (ev.target.closest && ev.target.closest('#election-county-header'))) return;
                Election.showStateDetailFromCountyView(stateCode);
            };
        }

        this.updateCountyViewTitle(stateCode);
        this.loadCountyElectionMap(stateCode);

        // Show the state's overall results in the sidebar by default
        this.selectState(stateCode, true);
    },

    closeCountyView: function () {
        var lastState = gameData.electionCountyViewState;
        gameData.electionCountyViewState = null;
        gameData.electionSelectedCounty = null;
        var nationalWrapper = document.getElementById('election-map-wrapper');
        var cvWrapper = document.getElementById('election-county-view-wrapper');
        if (cvWrapper) {
            cvWrapper.classList.add('hidden');
            cvWrapper.onclick = null;
        }
        if (nationalWrapper) nationalWrapper.classList.remove('hidden');

        if (this.countyMapUpdateInterval) {
            clearInterval(this.countyMapUpdateInterval);
            this.countyMapUpdateInterval = null;
        }
        this.hideMapTooltip();

        // Restore the previously-viewed state's results in the sidebar
        if (lastState && gameData.states[lastState]) {
            this.selectState(lastState);
        }
    },

    updateCountyViewTitle: function (stateCode) {
        var state = gameData.states[stateCode];
        var titleEl = document.getElementById('election-cv-title');
        if (titleEl) {
            var baseTitle = (state ? state.name.toUpperCase() : stateCode);
            if (this.isShiftMapMode()) {
                var year = this.getActiveShiftYear();
                titleEl.innerText = baseTitle + ' — COUNTY SHIFT VS ' + year;
            } else {
                titleEl.innerText = baseTitle + ' — COUNTY RESULTS';
            }
        }

        var distDiv = document.getElementById('elec-cv-districts');
        if (distDiv) {
            var rule = (typeof SPLIT_ELECTORAL_RULES !== 'undefined') ? SPLIT_ELECTORAL_RULES[stateCode] : null;
            if (rule && (stateCode === 'NE' || stateCode === 'ME')) {
                var split = (typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation)
                    ? Counties.calculateStateElectoralAllocation(stateCode, { useReportedVotes: true })
                    : null;

                var dresList = (split && split.districtResults) ? split.districtResults.slice() : [];
                dresList.sort(function (a, b) { return a.district.localeCompare(b.district); });

                var dhtml = '';
                for (var d = 0; d < dresList.length; d++) {
                    var dres = dresList[d];
                    var distName = dres.district;
                    var marginColor = '#444';
                    if (typeof Utils !== 'undefined' && Utils.getMarginColor) {
                        var totalDistVotes = 0;
                        for (var p in dres.votes) totalDistVotes += dres.votes[p];
                        var sortedParties = Object.keys(dres.votes).sort(function (a, b) { return dres.votes[b] - dres.votes[a]; });
                        var p1 = sortedParties[0] || 'D';
                        var p2 = sortedParties[1];
                        var marginPct = totalDistVotes > 0 ? ((dres.votes[p1] - (dres.votes[p2] || 0)) / totalDistVotes) * 100 : 0;
                        marginColor = Utils.getMarginColor(marginPct, p1);
                    }
                    var activeClass = (gameData.electionSelectedDistrict === distName) ? ' active' : '';
                    dhtml += `<div class="district-box${activeClass}" data-district="${distName}" style="background-color: ${marginColor};" onclick="Election.clickElectionCountyDistrict('${stateCode}', '${distName}')" onmousemove="Election.showDistrictTooltip(event, '${stateCode}', '${distName}')" onmouseleave="Election.hideMapTooltip()">${distName}</div>`;
                }
                distDiv.innerHTML = dhtml;
                distDiv.classList.remove('hidden');
            } else {
                distDiv.classList.add('hidden');
                distDiv.innerHTML = '';
            }
        }
    },

    clickElectionCountyDistrict: function (stateCode, districtName) {
        // Toggle check: if already selected, deselect and return to statewide
        if (districtName && gameData.electionSelectedDistrict === districtName) {
            districtName = null;
        }

        gameData.electionSelectedDistrict = districtName;
        gameData.electionSelectedCounty = null;
        this.highlightSelectedCounty(null);

        var allBoxes = document.querySelectorAll('.district-box');
        for (var b = 0; b < allBoxes.length; b++) {
            var bDist = allBoxes[b].getAttribute('data-district') || allBoxes[b].innerText;
            if (districtName && bDist === districtName) {
                allBoxes[b].classList.add('active');
            } else {
                allBoxes[b].classList.remove('active');
            }
        }

        this.selectState(stateCode, true);

        var svg = document.getElementById('county-election-map-svg');
        if (!svg) return;

        if (!districtName) {
            var paths = svg.querySelectorAll('path');
            for (var i = 0; i < paths.length; i++) {
                var path = paths[i];
                if (path.id && path.id.length >= 3 && path.id.charAt(0) === 'c' && path.style.display !== 'none') {
                    path.style.opacity = '1.0';
                }
            }
            return;
        }

        var rule = (typeof SPLIT_ELECTORAL_RULES !== 'undefined') ? SPLIT_ELECTORAL_RULES[stateCode] : null;
        if (!rule) return;

        var countiesInDistrict = [];
        if (typeof Counties !== 'undefined' && Counties.countyData) {
            for (var fips in Counties.countyData) {
                var county = Counties.countyData[fips];
                if (county.s !== stateCode) continue;

                var paddedFips = fips.padStart(5, '0');
                var inDistrict = false;

                if (rule.splitCounties && rule.splitCounties[paddedFips]) {
                    var segments = rule.splitCounties[paddedFips];
                    for (var sIdx = 0; sIdx < segments.length; sIdx++) {
                        if (segments[sIdx].district === districtName) {
                            inDistrict = true;
                            break;
                        }
                    }
                } else {
                    var d = (rule.countyDistrictMap && rule.countyDistrictMap[paddedFips]) || rule.defaultDistrict;
                    if (d === districtName) inDistrict = true;
                }

                if (inDistrict) countiesInDistrict.push(paddedFips);
            }
        }

        var paths = svg.querySelectorAll('path');
        for (var p = 0; p < paths.length; p++) {
            var path = paths[p];
            var pathId = path.id;

            if (pathId && pathId.length >= 3 && pathId.charAt(0) === 'c' && path.style.display !== 'none') {
                var f = pathId.substring(1).padStart(5, '0');
                var isMatch = countiesInDistrict.indexOf(f) !== -1;

                if (isMatch) {
                    path.style.opacity = '1.0';
                } else {
                    path.style.opacity = '0.15';
                }
            }
        }
    },

    loadCountyElectionMap: function (stateCode) {
        var self = this;
        var wrapper = document.getElementById('election-county-map-container');
        if (!wrapper) return;
        wrapper.innerHTML = '<div class="county-map-loading">Loading county map…</div>';

        var stateFips = STATES[stateCode] ? STATES[stateCode].fips : null;
        if (!stateFips) {
            wrapper.innerHTML = '<div class="county-map-loading">No county map available for this state.</div>';
            return;
        }

        var xhr = new XMLHttpRequest();
        xhr.open('GET', 'counties/uscountymap.svg', true);
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4 && xhr.status === 200) {
                var parser = new DOMParser();
                var svgDoc = parser.parseFromString(xhr.responseText, 'image/svg+xml');
                var svg = svgDoc.querySelector('svg');

                if (svg) {
                    svg.id = 'county-election-map-svg';
                    svg.style.width = '100%';
                    svg.style.height = '100%';

                    // Smaller pattern tile so stripes are visible at county
                    // zoom levels (uscountymap.svg has a much larger viewBox
                    // than map.svg, so the default 10x10 user-space pattern
                    // becomes a single-pixel speck that browsers may render
                    // as a solid dark fill).
                    self.injectFlipPatterns(svg, 'county', { stripeWidth: 1.2, tileWidth: 2.4, tileHeight: 2.4 });

                    var paths = svg.querySelectorAll('path');
                    var stateCountyPaths = [];

                    for (var i = 0; i < paths.length; i++) {
                        var path = paths[i];
                        var pathId = path.id;

                        if (pathId && pathId.charAt(0) === 'c') {
                            var fips = pathId.substring(1);
                            var paddedFips = fips.padStart(5, '0');
                            var countyStateFips = paddedFips.substring(0, 2);

                            if (countyStateFips === stateFips && Counties.countyData[fips]) {
                                stateCountyPaths.push(path);
                                path.style.display = 'block';
                                path.style.cursor = 'pointer';
                                path.style.stroke = '#ffffff';
                                path.style.strokeWidth = '0.5';

                                self.colorCountyPath(path, fips, stateCode);

                                (function (f) {
                                    path.onclick = function () { Election.showCountyDetail(f, true); };
                                    path.onmousemove = function (e) { Election.showCountyMapTooltip(e, f); };
                                    path.onmouseleave = function () { Election.hideMapTooltip(); };
                                })(fips);
                            } else {
                                path.style.display = 'none';
                            }
                        } else {
                            path.style.display = 'none';
                        }
                    }

                    var titleElements = svg.querySelectorAll('title');
                    for (var j = 0; j < titleElements.length; j++) {
                        if (titleElements[j].parentNode) {
                            titleElements[j].parentNode.removeChild(titleElements[j]);
                        }
                    }

                    wrapper.innerHTML = '';
                    wrapper.appendChild(svg);

                    if (stateCountyPaths.length === 0) {
                        wrapper.innerHTML = '<div class="county-map-loading">No counties found for this state.</div>';
                    } else {
                        self.focusOnStateCounties(svg, stateFips, stateCountyPaths);
                        if (gameData.electionSelectedDistrict) {
                            self.clickElectionCountyDistrict(stateCode, gameData.electionSelectedDistrict);
                        }
                        if (!self.analysisMode) {
                            if (self.countyMapUpdateInterval) clearInterval(self.countyMapUpdateInterval);
                            self.countyMapUpdateInterval = setInterval(function () {
                                if (!document.getElementById('county-election-map-svg')) {
                                    clearInterval(self.countyMapUpdateInterval);
                                    return;
                                }
                                self.updateCountyElectionColors();
                            }, 500);
                        }
                    }
                } else {
                    wrapper.innerHTML = '<div class="county-map-loading">Could not load county map.</div>';
                }
            } else if (xhr.readyState === 4) {
                wrapper.innerHTML = '<div class="county-map-loading">Failed to load county map.</div>';
            }
        };
        xhr.send();
    },

    colorCountyPath: function (path, fips, stateCode) {
        var county = Counties.countyData[fips];
        if (!county || !county.reportedVotes) {
            if (path._lastFill !== '#2a2a2a') { path.style.fill = '#2a2a2a'; path._lastFill = '#2a2a2a'; }
            return;
        }

        var targetFill = '#2a2a2a';
        if (!(Number(county.reportedPct) > 0)) {
            targetFill = this.unreportedFill(county);
        } else if (this.isShiftMapMode()) {
            var shiftYear = this.getActiveShiftYear();
            if (county.reportedPct > 0 && this.historicalMargins[shiftYear]) {
                var shift = this.computeCountyShiftForYear(fips, shiftYear);
                targetFill = shift === null ? '#2a2a2a' : Utils.getShiftColor(shift);
            }
        } else if (this.mapMode === 'projected') {
            if (!county.called && county.reportedPct > 0) {
                var countyCall = this.canCallCountyMathematically(county);
                if (countyCall.canCall) {
                    county.called = true;
                    county.calledFor = countyCall.calledFor;
                }
            }
            if (county.called || county.reportedPct >= 99.5) {
                var cDisplayWinner = county.calledFor || (county.reportedPct >= 99.5 && this.getVoteLeaderData(county.reportedVotes).leader);
                if (cDisplayWinner) {
                    var result2024 = this.getCounty2024Winner(fips);
                    var isFlip = result2024 && result2024 !== cDisplayWinner;
                    targetFill = isFlip
                        ? this.getFlipPatternFill('county', cDisplayWinner)
                        : this.getPartyColor(cDisplayWinner);
                }
            }
        } else {
            var cVotes = county.reportedVotes;
            var total = (cVotes.D || 0) + (cVotes.R || 0) + (cVotes.G || 0) + (cVotes.L || 0) + (cVotes.PSL || 0) + (cVotes.I || 0);
            if (total > 0) {
                var sortedParties = Object.keys(cVotes).sort(function (a, b) { return (cVotes[b] || 0) - (cVotes[a] || 0); });
                var p1 = sortedParties[0] || 'D';
                var p2 = sortedParties[1];
                var margin = (((cVotes[p1] || 0) - (cVotes[p2] || 0)) / total) * 100;
                targetFill = Utils.getMarginColor(margin, p1);
            }
        }
        if (path._lastFill !== targetFill) {
            path.style.fill = targetFill;
            path._lastFill = targetFill;
        }
    },

    updateCountyElectionColors: function () {
        var svg = document.getElementById('county-election-map-svg');
        if (!svg || !gameData.electionCountyViewState) return;
        var stateCode = gameData.electionCountyViewState;
        if (this.countySvgMapState !== stateCode || !this.countySvgMap) {
            this.countySvgMapState = stateCode;
            this.countySvgMap = [];
            var paths = svg.querySelectorAll('path');
            for (var i = 0; i < paths.length; i++) {
                var path = paths[i];
                if (path.id && path.id.charAt(0) === 'c') {
                    var fips = path.id.substring(1);
                    if (Counties.countyData[fips]) {
                        this.countySvgMap.push({ path: path, fips: fips });
                    }
                }
            }
        }
        for (var j = 0; j < this.countySvgMap.length; j++) {
            var item = this.countySvgMap[j];
            this.colorCountyPath(item.path, item.fips, stateCode);
        }
    },

    focusOnStateCounties: function (svg, stateFips, stateCountyPaths) {
        if (stateCountyPaths.length === 0) return;
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (var j = 0; j < stateCountyPaths.length; j++) {
            try {
                var bb = stateCountyPaths[j].getBBox();
                if (bb.width > 0 && bb.height > 0) {
                    minX = Math.min(minX, bb.x);
                    minY = Math.min(minY, bb.y);
                    maxX = Math.max(maxX, bb.x + bb.width);
                    maxY = Math.max(maxY, bb.y + bb.height);
                }
            } catch (e) { }
        }
        if (minX === Infinity) return;
        var padX = (maxX - minX) * 0.04;
        var padY = (maxY - minY) * 0.04;
        svg.setAttribute('viewBox', (minX - padX) + ' ' + (minY - padY) + ' ' + (maxX - minX + 2 * padX) + ' ' + (maxY - minY + 2 * padY));
    },

    highlightSelectedCounty: function (fips) {
        var svg = document.getElementById('county-election-map-svg');
        if (!svg) return;
        var prior = svg.querySelectorAll('path.county-selected');
        for (var i = 0; i < prior.length; i++) prior[i].classList.remove('county-selected');
        if (!fips) return;
        var padded = String(fips).padStart(5, '0');
        var sel = svg.querySelector('#c' + padded) || svg.querySelector('#c' + fips);
        if (sel) sel.classList.add('county-selected');
    },

    getCountyDistrictNames: function (stateCode, fips) {
        if (stateCode !== 'ME' && stateCode !== 'NE') return [];
        var rule = (typeof SPLIT_ELECTORAL_RULES !== 'undefined') ? SPLIT_ELECTORAL_RULES[stateCode] : null;
        if (!rule) return [];
        var key = String(fips || '').padStart(5, '0');
        if (rule.splitCounties && rule.splitCounties[key]) {
            var seen = {};
            return rule.splitCounties[key].map(function (segment) { return segment.district; }).filter(function (district) {
                if (seen[district]) return false;
                seen[district] = true;
                return true;
            }).sort();
        }
        return [((rule.countyDistrictMap && rule.countyDistrictMap[key]) || rule.defaultDistrict)];
    },

    buildCountyDistrictBoxes: function (stateCode, fips) {
        var districts = this.getCountyDistrictNames(stateCode, fips);
        if (!districts.length) return '';
        var split = (typeof Counties !== 'undefined' && Counties.calculateStateElectoralAllocation)
            ? Counties.calculateStateElectoralAllocation(stateCode, { useReportedVotes: true })
            : null;
        var resultByDistrict = {};
        if (split && split.districtResults) {
            for (var i = 0; i < split.districtResults.length; i++) {
                resultByDistrict[split.districtResults[i].district] = split.districtResults[i];
            }
        }
        var html = '<div class="sp-districts county-sidebar-districts">';
        for (var d = 0; d < districts.length; d++) {
            var district = districts[d];
            var result = resultByDistrict[district] || { votes: {} };
            var style = this.getDistrictBoxStyle(stateCode, district, result);
            var activeClass = gameData.electionSelectedDistrict === district ? ' active' : '';
            html += '<div class="district-box' + activeClass + '" data-district="' + district + '" style="' + style + '" ' +
                'onclick="Election.clickElectionCountyDistrict(\'' + stateCode + '\', \'' + district + '\')" ' +
                'onmousemove="Election.showDistrictTooltip(event, \'' + stateCode + '\', \'' + district + '\')" ' +
                'onmouseleave="Election.hideMapTooltip()">' + district + '</div>';
        }
        return html + '</div>';
    },

    // Render the county results into the right-side election sidebar
    // (mirrors how the main simulator displays county info in its
    // state panel). Clicking county SVG paths from the election map
    // routes here instead of opening the old corner overlay.
    showCountyDetail: function (fips, forceRefresh) {
        var county = Counties && Counties.countyData ? Counties.countyData[fips] : null;
        if (!county) return;

        if (gameData.electionSelectedCounty !== fips) gameData.electionSelectedDistrict = null;
        gameData.electionSelectedCounty = fips;
        this.highlightSelectedCounty(fips);

        var container = document.getElementById('election-state-info');
        if (!container) return;
        var hasActiveModal = document.getElementById('polls-history-modal') && !document.getElementById('polls-history-modal').classList.contains('hidden');
        if (!forceRefresh && (hasActiveModal || (container.querySelector && container.querySelector('button:hover, button:active, .district-box:hover, .county-drill-btn:hover, input:hover')))) return;

        var rVotes = county.reportedVotes || { D: 0, R: 0, G: 0, L: 0, PSL: 0, I: 0 };
        var reportingPct = county.reportedPct || 0;

        var projStatus = null;
        var countyDisplayWinner = reportingPct >= 100 ? this.getVoteLeaderData(rVotes).leader : county.calledFor;
        if (county.called || reportingPct >= 100) {
            var calledClass = countyDisplayWinner === 'D' ? 'called-dem' : (countyDisplayWinner === 'R' ? 'called-rep' : 'called-third');
            projStatus = { text: '✓ CALLED FOR ' + this.getCandidateNameForParty(countyDisplayWinner), cssClass: calledClass };
        } else if (reportingPct >= 100) {
            projStatus = { text: '100% REPORTING — COMPLETE', cssClass: '' };
        } else if (reportingPct > 0) {
            projStatus = { text: Math.floor(reportingPct) + '% REPORTING', cssClass: '' };
        } else {
            projStatus = { text: this.unreportedLabel(county), cssClass: '' };
        }

        var parentStateCode = gameData.electionCountyViewState || county.s || county.stateCode || null;
        var parentStateName = parentStateCode && gameData.states[parentStateCode] ? gameData.states[parentStateCode].name : '';

        var html = '<div class="elec-state-header">';
        html += '<div class="elec-title-with-history"><h2>' + (county.n || 'County') + '</h2>' + this.buildCountyDistrictBoxes(parentStateCode, fips) + '</div>';
        html += '<span class="elec-ev-badge">' + Utils.POPULATION_ICON + ' ' + (county.p || 0).toLocaleString() + '</span>';
        html += '</div>';
        if (parentStateName) {
            html += '<div class="elec-county-parent">' + parentStateName.toUpperCase() + (county.t ? ' • ' + Utils.getDisplayTier(county.t) : '') + '</div>';
        } else if (county.t) {
            html += '<div class="elec-county-parent">' + Utils.getDisplayTier(county.t) + '</div>';
        }
        html += '<div class="elec-reporting"><span id="elec-pct-reporting">' + Math.floor(reportingPct) + '%</span> Reporting</div>';
        var shiftYear = this.analysisMode ? this.getActiveShiftYear() : null;
        html += Utils.buildElectionRankedListHTML(rVotes, reportingPct, 0, projStatus, fips, shiftYear);
        if (parentStateCode) {
            html += `<button class="county-drill-btn" onclick="Election.showStateDetailFromCountyView('${parentStateCode}')">← BACK TO STATE RESULTS</button>`;
        }
        html += this.buildHistoricalComparisonPanel(fips);

        container.innerHTML = html;
    },

    // Show the full state results in the sidebar while remaining in
    // the county map view (triggered when the user clicks the map
    // background outside any county path).
    showStateDetailFromCountyView: function (stateCode) {
        if (!stateCode) stateCode = gameData.electionCountyViewState;
        if (!stateCode) return;
        gameData.electionSelectedCounty = null;
        this.highlightSelectedCounty(null);
        this.selectState(stateCode);
    },

    closeCountyDetail: function () {
        gameData.electionSelectedCounty = null;
        this.highlightSelectedCounty(null);
        var overlay = document.getElementById('county-detail-overlay');
        if (overlay) overlay.classList.add('hidden');
    }
};
