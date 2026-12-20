/* ============================================
   DECISION 2028 - WEEKLY NEWSPAPER / GOOGLE NEWS BROAD SHEET ENGINE
   ============================================ */

var Newspaper = {
    OUTLETS: [
        {
            id: 'associated_press',
            name: 'The National Chronicle',
            tagline: 'The Independent Wire of Record · Comprehensive Campaign Coverage',
            bias: 'neutral',
            badge: 'NATIONAL WIRE',
            badgeClass: 'bias-neutral',
            color: '#1f2937',
            accent: '#3b82f6',
            reporters: ['Marcus Brody', 'Arthur Vance', 'Elena Rostova', 'David Chen']
        },
        {
            id: 'sentinel',
            name: 'The Daily Sentinel',
            tagline: 'Defending Liberty, Free Markets, and the Heartland',
            bias: 'conservative',
            badge: 'CONSERVATIVE',
            badgeClass: 'bias-conservative',
            color: '#7f1d1d',
            accent: '#dc2626',
            reporters: ['Hunter Vance', 'Sarah Caldwell', 'Bradley Stone', 'Clint Harrison']
        },
        {
            id: 'dispatch',
            name: 'The Progressive Dispatch',
            tagline: 'The Voice of Labor, Justice, and Political Reform',
            bias: 'progressive',
            badge: 'PROGRESSIVE',
            badgeClass: 'bias-progressive',
            color: '#1e3a8a',
            accent: '#2563eb',
            reporters: ['Maya Lin-Chen', 'Derrick Thorne', 'Elena Ramos', 'Micah Sanders']
        },
        {
            id: 'insider',
            name: 'The Beltway Insider',
            tagline: 'Inside Scoops, Whispers, and Unfiltered Campaign Gossip',
            bias: 'sensationalist',
            badge: 'INSIDER GOSSIP',
            badgeClass: 'bias-sensationalist',
            color: '#92400e',
            accent: '#d97706',
            reporters: ['Chloe Davenport', 'Gabe Sterling', 'Tori Brooks', 'Nate Vance']
        }
    ],

    EXTRA_OUTLETS: [
        {
            id: 'financial',
            name: 'The Financial Standard',
            tagline: 'Markets, Capital Flows, and Campaign Economics',
            bias: 'business',
            badge: 'MARKETS & FISCAL',
            badgeClass: 'bias-business',
            color: '#065f46',
            accent: '#059669',
            reporters: ['Julian Sterling', 'Victoria Croft', 'Aaron Sterling-Vance']
        },
        {
            id: 'heartland',
            name: 'The Heartland Gazette',
            tagline: 'Ground Truth from Main Street and Industrial Communities',
            bias: 'regional',
            badge: 'HEARTLAND BEAT',
            badgeClass: 'bias-regional',
            color: '#475569',
            accent: '#64748b',
            reporters: ['Hank Miller', 'Rachel Kowalski', 'Jim Beauregard']
        }
    ],

    currentOutletIndex: 0,
    currentCategory: 'all',

    getAllOutlets: function() {
        return this.OUTLETS.concat(this.EXTRA_OUTLETS);
    },

    getOutlet: function(id) {
        var all = this.getAllOutlets();
        if (id) {
            var found = all.find(function(o) { return o.id === id || o.bias === id; });
            if (found) return found;
        }
        return this.OUTLETS[this.currentOutletIndex % this.OUTLETS.length];
    },

    cycleOutlet: function() {
        this.currentOutletIndex = (this.currentOutletIndex + 1) % this.OUTLETS.length;
        this.render();
    },

    // Pool of realistic, dynamic national & economic events that rotate
    NATIONAL_EVENTS_POOL: [
        {
            category: 'national',
            tag: 'ECONOMIC PULSE',
            outletId: 'financial',
            headline: 'INFLATION RATE COOLS TO 2.4% AS MARKETS ANTICIPATE MONETARY EASING',
            blurb: 'The Bureau of Labor Statistics reported wholesale consumer prices ticked downward for the second straight month. Federal Reserve officials hinted that benchmark borrowing costs may ease, igniting fierce debate along the campaign trail over credit for the cooling inflation trajectory.'
        },
        {
            category: 'national',
            tag: 'LABOR & JOBS',
            outletId: 'dispatch',
            headline: 'AUTO & CLEAN ENERGY WORKERS RATIFY HISTORIC CONTRACT IN RUST BELT',
            blurb: 'Union leaders announced a landmark agreement guaranteeing higher base wages and job guarantees at industrial plants in Michigan and Ohio. Grassroots organizers called it a victory for manufacturing workers, while business columnists warned of higher production overhead.'
        },
        {
            category: 'national',
            tag: 'SUPREME COURT',
            outletId: 'sentinel',
            headline: 'HIGH COURT AGREES TO REVIEW FEDERAL REGULATORY REACH IN LANDMARK SUIT',
            blurb: 'The Supreme Court signaled it will hear oral arguments challenging unelected federal rulemaking over commerce and energy. Conservative legal scholars praised the docket addition as a long-overdue check on the administrative state, while progressive groups voiced deep alarm.'
        },
        {
            category: 'national',
            tag: 'ENERGY & COMMODITIES',
            outletId: 'financial',
            headline: 'DOMESTIC CRUDE OIL TOUCHES MULTI-MONTH LOWS, EASING PUMP PRICES',
            blurb: 'Record domestic refining capacity and steady crude production sent retail gasoline prices down an average of 14 cents per gallon nationwide. Campaign operatives in suburban swing districts welcomed the price drop as relief for commuting families.'
        },
        {
            category: 'national',
            tag: 'CAPITOL HILL',
            outletId: 'associated_press',
            headline: 'BIPARTISAN COMMITTEE UNVEILS REVISED BORDER SECURITY & ASYLUM DRAFT',
            blurb: 'A bipartisan group of senators released a compromised legislative blueprint expanding border patrol funding and revamping asylum screening proceedings. Both party wings quickly mobilized, with populists decrying loopholes and advocates questioning detention caps.'
        },
        {
            category: 'national',
            tag: 'AGRICULTURE & TRADE',
            outletId: 'heartland',
            headline: 'HEARTLAND GRAIN COOPERATIVES REPORT RECORD EXPORT SHIPMENTS TO ASIA',
            blurb: 'Midwestern agricultural terminals reported strong autumn export volume for soybeans and feed grain, providing vital cash flow to family farms amid stalled negotiations over the multi-year Congressional Farm Bill.'
        },
        {
            category: 'national',
            tag: 'TECH & AI',
            outletId: 'insider',
            headline: 'SENATE PANEL PROBES AI CAMPAIGN DISINFORMATION AND DIGITAL AD TRANSPARENCY',
            blurb: 'Silicon Valley tech executives spent hours in a tense Congressional hearing facing sharp questions on synthetic voice ads and micro-targeting transparency. Campaign strategists privately acknowledge digital operations are heavily testing autonomous media generators.'
        },
        {
            category: 'national',
            tag: 'HEALTHCARE & DRUGS',
            outletId: 'dispatch',
            headline: 'FEDERAL PRESCRIPTION DRUG PRICE CAPS EXPAND TO TEN MORE MEDICATIONS',
            blurb: 'Federal health regulators finalized price-negotiation terms for widely used cardiovascular and diabetes medications, delivering noticeable out-of-pocket savings to older voters and sparking clashes between pharmaceutical lobbyists and healthcare advocates.'
        }
    ],

    // Palace intrigue & gossip scoops
    WHISPERS_POOL: [
        {
            category: 'whispers',
            tag: 'BELTWAY SCOOP',
            outletId: 'insider',
            headline: 'OVERHEARD AT CAPITAL GRILLE: PRIVATE DONOR FRETTING OVER EARLY MAP',
            blurb: 'Over ribeyes and dry martinis, high-dollar bundlers were overheard whispering about unreleased tracking numbers. Several key benefactors are reportedly quietly hedging their bets, withholding third-tranche checks until the early-state picture solidifies.'
        },
        {
            category: 'whispers',
            tag: 'CAMPAIGN LEAKS',
            outletId: 'insider',
            headline: 'STAFF SPATS REPORTED IN ADJACENT WAR ROOM OVER DEBATE STRATEGY',
            blurb: 'Aides are privately venting about debate preparation friction. Sources describe mock debate sessions spiraling into heated disagreements over whether to adopt a sharp contrast approach or pivot to uplifting general-election themes.'
        },
        {
            category: 'whispers',
            tag: 'HOTEL SUITE WHISPERS',
            outletId: 'insider',
            headline: 'SUPER PAC ENVOYS QUIETLY SHOP TELEVISION RESERVATIONS FOR SUPER TUESDAY',
            blurb: 'Media buyers affiliated with outside expenditure committees have placed tentative multi-million dollar holds on broadcast inventory across Atlanta, Charlotte, and Phoenix, signaling an impending autumn airwaves war.'
        }
    ],

    generateContent: function() {
        var primary=typeof PrimaryNative!=='undefined'&&PrimaryNative.active(),p=primary&&PrimaryCampaign.state();
        var now=gameData.currentDate instanceof Date?gameData.currentDate:new Date(gameData.currentDate),day=isFinite(now.getTime())?now.toISOString().slice(0,10):'';
        var week=gameData.currentWeek||0,articles=[],outlet=this.getOutlet('associated_press'),self=this;
        function safe(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
        function add(id,category,tag,headline,blurb){var article={id:id,category:category,tag:tag,outlet:outlet,reporter:'Campaign Desk',time:'This week',headline:safe(headline),blurb:safe(blurb)};articles.push(article);return article;}
        var contests=p?(p.contests||[]).filter(function(c){return c.status==='complete'&&c.result&&c.date<=day&&c.date>=PrimaryRules.datePlus(day,-7);}):[];
        var lead;
        if(contests.length){var c=contests[contests.length-1],rank=Object.keys(c.result.votes||{}).sort(function(a,b){return c.result.votes[b]-c.result.votes[a];}),winner=PrimaryCampaign.actor(rank[0]);
            if(winner){var margin=(c.result.shares[rank[0]]||0)-(c.result.shares[rank[1]]||0);lead=add('lead-1','lead','PRIMARY RESULTS',winner.candidate.name+' wins '+c.name,winner.candidate.name+' received '+(c.result.shares[rank[0]]||0).toFixed(1)+'% of the vote, a '+margin.toFixed(1)+'-point lead, and '+(c.result.delegates[rank[0]]||0)+' delegates. '+(contests.length>1?contests.length+' contests concluded this week.':''));}}
        if(!lead&&p){var rows=PrimaryCampaign.getPoll(p.playerParty,null),published=p.nativePolls&&p.nativePolls['USA|'+p.playerParty],top,undecided;
            if(published){top=Object.keys(published).filter(function(id){return id!=='Undecided'&&p.actors[id];}).sort(function(a,b){return published[b]-published[a];}).slice(0,3).map(function(id){return p.actors[id].candidate.name+' '+Number(published[id]).toFixed(1)+'%';});undecided=published.Undecided||0;}
            else{top=rows.slice(0,3).map(function(r){return r.name+' '+(r.share*(1-(rows.undecided||0))).toFixed(1)+'%';});undecided=(rows.undecided||0)*100;}
            lead=add('lead-1','lead','PRIMARY TRACKER','The nomination race this week',top.join(', ')+'. Undecided: '+undecided.toFixed(1)+'%. These are modeled estimates, not votes cast.');}
        if(!lead){var poll=typeof Utils!=='undefined'&&Utils.getNationalPollingByParty?Utils.getNationalPollingByParty():null;
            var details=poll?Object.keys(poll).filter(function(k){return Number.isFinite(Number(poll[k]));}).map(function(k){return k+' '+Number(poll[k]).toFixed(1)+'%';}).join(', '):'A national estimate is not yet available.';
            lead=add('lead-1','lead','NATIONAL TRACKER','The general election this week',details);}
        var debates=(gameData.debateResults||[]).filter(function(d){return d.week===week||(d.date===day);});
        debates.forEach(function(d,i){add('debate-'+i,'national','POST-DEBATE VIEWER POLL',d.label+': '+d.results[0].name+' leads simulated viewer poll',d.results.map(function(r){return r.name+' '+r.poll.toFixed(1)+'%';}).join(', ')+'. Simulated share choosing each participant as the strongest performer; topics: '+((d.topics||[]).join(', ')||'general campaign issues')+'.');});
        if(p){var upcoming=PrimaryCampaign.upcoming(p.playerParty,3);if(upcoming.length)add('calendar','national','ON THE CALENDAR','Next contests approach',upcoming.map(function(c){return c.name+' on '+c.date+' ('+c.delegates+' delegates)';}).join('; ')+'.');
            (p.history||[]).filter(function(e,index,all){return all.findIndex(function(x){return x.date===e.date&&x.text===e.text;})===index&&e.date>PrimaryRules.datePlus(day,-7)&&e.date<=day&&['result','endorsement','withdrawal','scandal','convention','nomination','weather'].indexOf(e.type)>=0;}).slice(-8).forEach(function(e,i){add('event-'+i,'opponents',e.type.toUpperCase(),e.text,e.text);});}
        (gameData.weeklyNewsEvents||[]).filter(function(text){return /economic report|national crisis|international event|market shock|gaffe|controversy/i.test(text)&&!/quiet news week/i.test(text);}).slice(-3).forEach(function(text,i){add('world-'+i,'national','DEVELOPING STORY',text,'The campaign news cycle registered this development: '+text+' The development changes the backdrop for the candidates’ next messages.');});
        if(typeof Debates!=='undefined'&&Debates.upcoming){var next=Debates.upcoming()[0];if(next)add('upcoming-debate','national','UPCOMING DEBATE',next.label+' scheduled for '+next.date,'Projected scenario date. Campaigns can prepare and select a debate focus before the event.');}
        if(p&&p.nativePolls&&p.nativePreviousPolls){var current=p.nativePolls['USA|'+p.playerParty],previous=p.nativePreviousPolls['USA|'+p.playerParty];
            if(current&&previous&&Number.isFinite(current[p.playerId])&&Number.isFinite(previous[p.playerId])){var change=current[p.playerId]-previous[p.playerId],name=p.actors[p.playerId].candidate.name;
                add('movement','player','POLL MOVEMENT',name+(Math.abs(change)<0.1?' holds steady':change>0?' gains ground':' loses ground')+' in the national primary tracker',name+' is at '+current[p.playerId].toFixed(1)+'%, '+(change>=0?'+':'')+change.toFixed(1)+' points compared with the previous published weekly estimate. Polling estimates can move without predicting the final result.');}}
        var seen={};(gameData.weeklyNewsEvents||[]).slice(-30).forEach(function(text,i){if(seen[text]||/queued|week advanced|campaign launched/i.test(text))return;seen[text]=true;
            if(!/rally|town hall|speech|canvass|advertis|\bads?\b|endorse|scandal|research|fundrais|debate|office|volunteer/i.test(text))return;
            var mine=gameData.candidate&&text.indexOf(gameData.candidate.name)>=0,tag=/rally|speech|town hall/i.test(text)?'ON THE TRAIL':/ads?|advertis/i.test(text)?'ADVERTISING':/endorse/i.test(text)?'ENDORSEMENTS':'CAMPAIGN UPDATE';
            var person=gameData.candidate&&text.indexOf(gameData.candidate.name)>=0?gameData.candidate.name:null;
            if(!person&&p)Object.values(p.actors).some(function(a){if(text.indexOf(a.candidate.name)>=0){person=a.candidate.name;return true;}return false;});
            var headline=person?(tag==='ADVERTISING'?person+' invests in advertising':tag==='ON THE TRAIL'?person+' returns to the campaign trail':person+' makes a campaign move'):text;
            var detail=tag==='ADVERTISING'?' The buy adds to the campaign’s paid outreach in that area.':tag==='ON THE TRAIL'?' The appearance is part of the campaign’s effort to reach voters and energize supporters.':tag==='ENDORSEMENTS'?' Endorsements can affect coalition support and campaign strategy.':'';
            add('trail-'+i,mine?'player':'opponents',tag,headline,text+detail);});
        if(articles.length===1)add('resources','player','CAMPAIGN FINANCES',(gameData.candidate?gameData.candidate.name:'Campaign')+' reports current resources','The campaign has $'+Number(gameData.funds||0).toFixed(1)+' million available and '+Number(gameData.energy||0)+' energy remaining.');
        return {outlet:this.getOutlet(),dateStr:isFinite(now.getTime())?now.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}):'Election Season 2028',week:week,lead:lead,articles:articles,blurbs:articles.slice(1,4).map(function(a){return {title:a.headline,text:a.blurb};}),isPrimary:primary};
    },

    show: function() {
        if (gameData.suppressNewspaper) return;
        var modal = document.getElementById('newspaper-modal');
        if (!modal) {
            this.createModalDOM();
            modal = document.getElementById('newspaper-modal');
        }
        if (modal) {
            this.render();
            modal.classList.remove('hidden');
        }
    },

    close: function() {
        var modal = document.getElementById('newspaper-modal');
        if (modal) modal.classList.add('hidden');
    },

    toggleSuppress: function(checked) {
        gameData.suppressNewspaper = !!checked;
        if (checked && typeof Utils !== 'undefined') {
            Utils.showToast('Newspaper popup muted for remaining turns.');
        }
    },

    setCategory: function(cat) {
        this.currentCategory = cat || 'all';
        var pills = document.querySelectorAll('.news-pill');
        for (var i = 0; i < pills.length; i++) {
            if (pills[i].getAttribute('data-cat') === this.currentCategory) {
                pills[i].classList.add('active');
            } else {
                pills[i].classList.remove('active');
            }
        }
        var cards = document.querySelectorAll('.newspaper-card, .newspaper-hero-card');
        for (var j = 0; j < cards.length; j++) {
            var cardCat = cards[j].getAttribute('data-cat');
            if (this.currentCategory === 'all' || cardCat === this.currentCategory) {
                cards[j].style.display = '';
            } else {
                cards[j].style.display = 'none';
            }
        }
    },

    createModalDOM: function() {
        if (document.getElementById('newspaper-modal')) return;
        var div = document.createElement('div');
        div.id = 'newspaper-modal';
        div.className = 'modal hidden';
        div.onclick = function(e) {
            if (e.target === div) Newspaper.close();
        };
        div.innerHTML = '<div class="newspaper-container" id="newspaper-container"></div>';
        document.body.appendChild(div);
    },

    render: function() {
        var container = document.getElementById('newspaper-container');
        if (!container) return;
        var data = this.generateContent();
        var articles = data.articles || [];

        // Count categories for pill badges
        var counts = { all: articles.length, lead: 0, opponents: 0, player: 0, national: 0, whispers: 0 };
        articles.forEach(function(a) {
            if (counts[a.category] !== undefined) counts[a.category]++;
        });

        var html = '<div class="newspaper-sheet">';

        // 1. Newspaper Top Masthead
        html += '<header class="newspaper-masthead">' +
            '<div class="newspaper-dateline">' +
                '<span>VOL. CXXVIII No. ' + (40 + data.week) + '</span>' +
                '<span>' + data.dateStr.toUpperCase() + '</span>' +
                '<span>NATIONAL DIGEST & OPPONENT DISPATCHES · $2.50</span>' +
            '</div>' +
            '<div class="newspaper-branding-row">' +
                '<div class="newspaper-title-group">' +
                    '<h1 class="newspaper-title">THE NATIONAL DISPATCH</h1>' +
                    '<div class="newspaper-tagline">Weekly Intelligence Feed · Multi-Outlet Opponent Wire & National Affairs</div>' +
                '</div>' +
                '<button class="newspaper-close-btn" onclick="Newspaper.close()" title="Close Newsletter" aria-label="Close">&times;</button>' +
            '</div>' +
        '</header>';

        // 2. Google News-Style Topic Pills Bar
        html += '<nav class="newspaper-nav-bar" role="tablist">' +
            '<span class="newspaper-nav-label">SECTIONS:</span>' +
            '<button class="news-pill' + (this.currentCategory === 'all' ? ' active' : '') + '" data-cat="all" onclick="Newspaper.setCategory(\'all\')">All Reports (' + counts.all + ')</button>' +
            '<button class="news-pill' + (this.currentCategory === 'opponents' ? ' active' : '') + '" data-cat="opponents" onclick="Newspaper.setCategory(\'opponents\')">Rival Candidates (' + counts.opponents + ')</button>' +
            '<button class="news-pill' + (this.currentCategory === 'player' ? ' active' : '') + '" data-cat="player" onclick="Newspaper.setCategory(\'player\')">Campaign Trail (' + counts.player + ')</button>' +
            '<button class="news-pill' + (this.currentCategory === 'national' ? ' active' : '') + '" data-cat="national" onclick="Newspaper.setCategory(\'national\')">National & Economy (' + counts.national + ')</button>' +
            '<button class="news-pill' + (this.currentCategory === 'whispers' ? ' active' : '') + '" data-cat="whispers" onclick="Newspaper.setCategory(\'whispers\')">Beltway Whispers (' + counts.whispers + ')</button>' +
        '</nav>';

        // 3. News Feed Container
        html += '<div class="newspaper-feed">';

        // Lead Hero Article
        if (data.lead) {
            var lead = data.lead;
            var leadOutlet = lead.outlet || Newspaper.getOutlet();
            html += '<article class="newspaper-hero-card" data-cat="lead" style="display:' + (this.currentCategory === 'all' || this.currentCategory === 'lead' ? '' : 'none') + '; border-left-color:' + leadOutlet.accent + ';">' +
                '<div class="news-meta-row">' +
                    '<span class="news-outlet-name">' + leadOutlet.name + '</span>' +
                    '<span class="news-bias-badge ' + (leadOutlet.badgeClass || 'bias-neutral') + '">' + (leadOutlet.badge || leadOutlet.bias.toUpperCase()) + '</span>' +
                    '<span class="news-bullet">·</span>' +
                    '<span class="news-time">' + lead.time + '</span>' +
                '</div>' +
                '<div class="news-tag-badge">★ TOP REPORT · ' + lead.tag + '</div>' +
                '<h2 class="newspaper-hero-headline">' + lead.headline + '</h2>' +
                '<div class="news-byline">By ' + lead.reporter + '</div>' +
                '<p class="newspaper-hero-blurb">' + lead.blurb + '</p>' +
            '</article>';
        }

        // Grid of Biased News Stories
        html += '<div class="newspaper-grid">';
        for (var i = 0; i < articles.length; i++) {
            var art = articles[i];
            if (art.category === 'lead') continue; // already displayed as hero

            var o = art.outlet || Newspaper.getOutlet();
            var isVisible = (this.currentCategory === 'all' || this.currentCategory === art.category);

            html += '<div class="newspaper-card" data-cat="' + art.category + '" style="display:' + (isVisible ? '' : 'none') + '; border-top-color:' + o.accent + ';">' +
                '<div class="news-card-meta">' +
                    '<span class="news-outlet-name">' + o.name + '</span>' +
                    '<span class="news-bias-badge ' + (o.badgeClass || 'bias-neutral') + '">' + (o.badge || o.bias.toUpperCase()) + '</span>' +
                    '<span class="news-time">' + art.time + '</span>' +
                '</div>' +
                '<div class="news-tag-badge">[' + art.tag + ']</div>' +
                '<h3 class="news-card-headline">' + art.headline + '</h3>' +
                '<div class="news-byline">By ' + art.reporter + '</div>' +
                '<p class="news-card-blurb">' + art.blurb + '</p>' +
            '</div>';
        }
        html += '</div>'; // .newspaper-grid

        html += '</div>'; // .newspaper-feed

        // 4. Footer with Mute and Continue
        html += '<footer class="newspaper-footer">' +
            '<label class="newspaper-mute-label">' +
                '<input type="checkbox" ' + (gameData.suppressNewspaper ? 'checked' : '') + ' onchange="Newspaper.toggleSuppress(this.checked)"> ' +
                'Skip automatic weekly popup for future turns' +
            '</label>' +
            '<button class="newspaper-done-btn" onclick="Newspaper.close()">CONTINUE CAMPAIGN →</button>' +
        '</footer>';

        html += '</div>'; // .newspaper-sheet
        container.innerHTML = html;
    }
};

window.Newspaper = Newspaper;
