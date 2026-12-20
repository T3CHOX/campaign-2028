/**
 * Interactive Guided Mode / Tutorial System
 * Step-by-step interactive walkthrough for Campaign 2028 simulator.
 */
var Tutorial = (function() {
    var active = false;
    var currentStep = 0;

    var steps = [
        {
            title: 'Campaign HUD & Vitals',
            target: '.hud-header',
            text: 'Track your campaign essentials across the top HUD: <strong>Funds</strong> to finance rallies and media buys, <strong>Energy</strong> to take decisive candidate actions, <strong>Momentum</strong> that amplifies weekly polling shifts, and <strong>Net Favorability</strong> reflecting public approval.',
            position: 'bottom'
        },
        {
            title: 'Interactive Map & Map Modes',
            target: '.campaign-map-mode-toggle',
            text: 'Switch between map views using the top-left mode controls: <strong>Primary Elections</strong> with quick party toggles, <strong>General Election</strong> previewing national projections, <strong>Favorability</strong>, and <strong>Turnout</strong>. Click any state to drill down into its county map and delegate breakdown.',
            position: 'bottom'
        },
        {
            title: 'Sidebar Intelligence & Top Issues',
            target: '#sidebar',
            text: 'The sidebar reveals critical state intelligence: <strong>Top 3 Issues</strong> driving each electorate, county population, demographic coalitions, and candidate polling. Top issues stay consistent and reflect the true priorities of that state\'s electorate.',
            position: 'left'
        },
        {
            title: 'Campaign Actions & Media Buys',
            target: '#ground-ops-panel',
            fallbackTarget: '#sidebar',
            text: 'Open Ground Ops from a county to build field offices and choose their focus. County Ground Ops shows coverage from local and neighboring offices and the turnout bonus earned so far.',
            position: 'left'
        },
        {
            title: 'Early Voting Stages & Batches',
            target: '#sp-ev',
            fallbackTarget: '#sidebar',
            text: 'In states with early voting, ballots accumulate weekly in stages leading up to contest dates. Certain states report cumulative party-registered ballots batch by batch, giving strategic insight into voter turnout before election day.',
            position: 'left'
        },
        {
            title: 'Advancing the Race',
            target: '.next-turn-btn',
            text: 'Ready to execute your strategy? Click <strong>NEXT WEEK →</strong> to advance the calendar, observe opponent campaign moves and attack ads, unlock debates, and watch live contest results roll in!',
            position: 'bottom'
        }
    ];

    function init() {
        if (document.getElementById('guided-mode-btn')) return;

        // Create small transparent button in the bottom corner
        var btn = document.createElement('button');
        btn.id = 'guided-mode-btn';
        btn.className = 'guided-mode-toggle-btn';
        btn.title = 'Toggle Interactive Guided Mode';
        btn.innerHTML = '<i class="fa-solid fa-compass"></i> <span>GUIDE</span>';
        btn.onclick = function() { Tutorial.toggle(); };
        document.body.appendChild(btn);

        // Create overlay and card
        var overlay = document.createElement('div');
        overlay.id = 'tutorial-overlay';
        overlay.className = 'tutorial-overlay hidden';
        overlay.onclick = function(e) {
            if (e.target === overlay) Tutorial.stop();
        };

        var card = document.createElement('div');
        card.id = 'tutorial-card';
        card.className = 'tutorial-card hidden';
        document.body.appendChild(overlay);
        document.body.appendChild(card);

        // Keyboard handler
        document.addEventListener('keydown', function(e) {
            if (!active) return;
            if (e.key === 'Escape') Tutorial.stop();
            else if (e.key === 'ArrowRight' || e.key === 'Enter') Tutorial.next();
            else if (e.key === 'ArrowLeft') Tutorial.prev();
        });
    }

    function toggle() {
        if (active) stop();
        else start();
    }

    function start() {
        active = true;
        currentStep = 0;
        updateUI();
    }

    function stop() {
        active = false;
        var btn = document.getElementById('guided-mode-btn');
        if (btn) btn.classList.remove('active');
        var overlay = document.getElementById('tutorial-overlay');
        if (overlay) overlay.classList.add('hidden');
        var card = document.getElementById('tutorial-card');
        if (card) card.classList.add('hidden');
        removeSpotlight();
    }

    function next() {
        if (currentStep < steps.length - 1) {
            currentStep++;
            updateUI();
        } else {
            stop();
        }
    }

    function prev() {
        if (currentStep > 0) {
            currentStep--;
            updateUI();
        }
    }

    function removeSpotlight() {
        var old = document.querySelectorAll('.tutorial-spotlight');
        for (var i = 0; i < old.length; i++) {
            old[i].classList.remove('tutorial-spotlight');
        }
    }

    function updateUI() {
        var btn = document.getElementById('guided-mode-btn');
        if (btn) btn.classList.add('active');

        var overlay = document.getElementById('tutorial-overlay');
        var card = document.getElementById('tutorial-card');
        if (!overlay || !card) return;

        overlay.classList.remove('hidden');
        card.classList.remove('hidden');

        var step = steps[currentStep];
        removeSpotlight();

        var el = document.querySelector(step.target);
        if (!el && step.fallbackTarget) el = document.querySelector(step.fallbackTarget);
        if (el) el.classList.add('tutorial-spotlight');

        var isLast = currentStep === steps.length - 1;
        var isFirst = currentStep === 0;

        card.innerHTML =
            '<div class="tutorial-card-header">' +
                '<span class="tutorial-step-tag">STEP ' + (currentStep + 1) + ' OF ' + steps.length + '</span>' +
                '<button type="button" class="tutorial-close-btn" onclick="Tutorial.stop()" title="Close Guided Mode">✕</button>' +
            '</div>' +
            '<h3 class="tutorial-card-title">' + step.title + '</h3>' +
            '<p class="tutorial-card-body">' + step.text + '</p>' +
            '<div class="tutorial-card-actions">' +
                '<button type="button" class="tutorial-btn tutorial-btn-secondary" onclick="Tutorial.prev()"' + (isFirst ? ' style="visibility:hidden;"' : '') + '>← Back</button>' +
                '<div style="display: flex; gap: 8px;">' +
                    '<button type="button" class="tutorial-btn tutorial-btn-secondary" onclick="Tutorial.stop()">Exit</button>' +
                    '<button type="button" class="tutorial-btn tutorial-btn-primary" onclick="Tutorial.next()">' + (isLast ? 'Finish ✓' : 'Next →') + '</button>' +
                '</div>' +
            '</div>';

        // Position card near target or centered
        positionCard(card, el, step.position);
    }

    function positionCard(card, targetEl, pos) {
        if (!targetEl) {
            card.style.top = '50%';
            card.style.left = '50%';
            card.style.transform = 'translate(-50%, -50%)';
            return;
        }

        var rect = targetEl.getBoundingClientRect();
        var cardWidth = 360;
        var cardHeight = 220;

        var top = 0, left = 0;

        if (pos === 'bottom') {
            top = rect.bottom + 16;
            left = Math.max(20, Math.min(window.innerWidth - cardWidth - 20, rect.left + (rect.width - cardWidth) / 2));
        } else if (pos === 'left') {
            top = Math.max(80, Math.min(window.innerHeight - cardHeight - 20, rect.top + 40));
            left = Math.max(20, rect.left - cardWidth - 20);
        } else {
            top = Math.max(80, rect.top);
            left = Math.max(20, Math.min(window.innerWidth - cardWidth - 20, rect.left));
        }

        card.style.top = top + 'px';
        card.style.left = left + 'px';
        card.style.transform = 'none';
    }

    // Auto-init on DOMContentLoaded or immediate
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        init: init,
        toggle: toggle,
        start: start,
        stop: stop,
        next: next,
        prev: prev,
        isActive: function() { return active; }
    };
})();

