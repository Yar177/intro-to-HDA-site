// Study tools: objectives self-check, key-term flashcards, print sheet, and
// hub progress. Pages are complete without JavaScript; this script adds the
// interactive layer. Progress is kept in localStorage under "study:v1:".
(function () {
    'use strict';

    var PREFIX = 'study:v1:';
    function load(key, fallback) {
        try {
            var v = localStorage.getItem(PREFIX + key);
            return v ? JSON.parse(v) : fallback;
        } catch (e) { return fallback; }
    }
    function save(key, value) {
        try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
    }
    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

    var dataEl = document.getElementById('studyData');
    var data = null;
    try { data = dataEl ? JSON.parse(dataEl.textContent) : null; } catch (e) { data = null; }
    var chapter = data ? data.chapter : null;

    var objState = chapter ? load(chapter + ':objectives', {}) : {};
    var marks = chapter ? load(chapter + ':cards', {}) : {};
    var practiceState = chapter ? load(chapter + ':practice', {}) : {};

    // Short summary the hub page reads to show progress per chapter; it also
    // refreshes the progress strip at the top of a review page.
    function saveSummary() {
        if (!chapter || !data) return;
        var core = data.cards.filter(function (c) { return c.core; });
        var objIds = Array.prototype.map.call(document.querySelectorAll('#studyObjectives li[data-id]'), function (li) { return li.getAttribute('data-id'); });
        var ppIds = Array.prototype.map.call(document.querySelectorAll('.pp-item[data-id]'), function (el) { return el.getAttribute('data-id'); });
        var s = {
            known: core.filter(function (c) { return marks[c.id] === 'k'; }).length,
            core: core.length,
            got: objIds.filter(function (id) { return objState[id] === 'got'; }).length,
            objectives: objIds.length,
            solved: ppIds.filter(function (id) { return practiceState[id] === 'right'; }).length,
            problems: ppIds.length,
        };
        var qz = load(chapter + ':quiz', null);
        if (document.getElementById('quizData')) {
            s.quizBest = qz && qz.best != null ? qz.best : null;
            s.quizTotal = JSON.parse(document.getElementById('quizData').textContent).items.length;
        }
        save(chapter + ':summary', s);
        renderDash(s);
    }

    function renderDash(s) {
        var set = function (key, a, b) {
            var el = document.querySelector('[data-stat="' + key + '"] .sd-num');
            if (el) el.textContent = a + ' / ' + b;
        };
        set('core', s.known, s.core);
        set('objectives', s.got, s.objectives);
        set('practice', s.solved, s.problems);
        if (s.quizTotal) set('quiz', s.quizBest == null ? '\u2013' : s.quizBest, s.quizTotal);
    }

    // ---- objectives checklist ----------------------------------------------
    function initObjectives() {
        var list = document.getElementById('studyObjectives');
        if (!list || !chapter) return;
        var items = Array.prototype.slice.call(list.querySelectorAll('li[data-id]'));
        var summary = document.getElementById('objSummary');
        var choices = [['got', 'Got it'], ['not', 'Not yet']];

        function render() {
            var got = 0;
            var not = 0;
            items.forEach(function (li) {
                var s = objState[li.getAttribute('data-id')];
                if (s === 'got') got += 1;
                if (s === 'not') not += 1;
                li.classList.toggle('is-got', s === 'got');
                li.classList.toggle('is-not', s === 'not');
                li.querySelectorAll('.obj-btn').forEach(function (b) {
                    b.setAttribute('aria-pressed', b.getAttribute('data-state') === s ? 'true' : 'false');
                });
            });
            if (summary) {
                var text = got + ' of ' + items.length + ' objectives marked Got it';
                if (not) text += '; ' + plural(not, 'objective', 'objectives') + ' to revisit in the chapter';
                summary.textContent = text + '.';
            }
            saveSummary();
        }

        items.forEach(function (li, i) {
            var id = li.getAttribute('data-id');
            var group = document.createElement('div');
            group.className = 'obj-toggle';
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', 'Objective ' + (i + 1) + ' status');
            choices.forEach(function (choice) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'obj-btn obj-' + choice[0];
                b.setAttribute('data-state', choice[0]);
                b.textContent = choice[1];
                b.addEventListener('click', function () {
                    if (objState[id] === choice[0]) delete objState[id];
                    else objState[id] = choice[0];
                    save(chapter + ':objectives', objState);
                    render();
                });
                group.appendChild(b);
            });
            li.appendChild(group);
        });
        render();
    }

    // ---- flashcards ----------------------------------------------------------
    function initFlashcards() {
        var app = document.getElementById('flashcards-app');
        if (!app || !data || !data.cards.length) return;

        var prefs = load('prefs', { deck: 'core', reverse: false, shuffle: false });
        var coreCards = data.cards.filter(function (c) { return c.core; });
        if (!coreCards.length) prefs.deck = 'all';
        var queue = [];
        var pos = 0;
        var flipped = false;
        var reviewingMissed = false;

        app.innerHTML = ''
            + '<div class="fc-toolbar">'
            + '<div class="fc-seg" role="group" aria-label="Deck">'
            + '<button type="button" data-deck="core">Core (' + coreCards.length + ')</button>'
            + '<button type="button" data-deck="all">All terms (' + data.cards.length + ')</button>'
            + '</div>'
            + '<label class="study-check"><input type="checkbox" data-opt="reverse"> Definition first</label>'
            + '<label class="study-check"><input type="checkbox" data-opt="shuffle"> Shuffle</label>'
            + '</div>'
            + '<div class="fc-session">'
            + '<div class="fc-meter"><p class="fc-status"></p><div class="fc-meter-track" aria-hidden="true"><span class="fc-meter-bar"></span></div></div>'
            + '<div class="fc-stage">'
            + '<button type="button" class="fc-arrow" data-act="prev" aria-label="Previous card"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>'
            + '<button type="button" class="fc-card" aria-describedby="fcKeys">'
            + '<span class="fc-inner">'
            + '<span class="fc-face fc-front"><span class="fc-label"></span><span class="fc-content"></span><span class="fc-tap" aria-hidden="true">Click the card or press Space to flip</span></span>'
            + '<span class="fc-face fc-back" aria-hidden="true"><span class="fc-label"></span><span class="fc-echo"></span><span class="fc-content"></span></span>'
            + '</span>'
            + '</button>'
            + '<button type="button" class="fc-arrow" data-act="next" aria-label="Next card"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button>'
            + '</div>'
            + '<div class="fc-grade">'
            + '<button type="button" class="gr-btn gr-btn-primary fc-show" data-act="flip">Show answer</button>'
            + '<button type="button" class="gr-btn fc-learning" data-act="learning" hidden>Still learning</button>'
            + '<button type="button" class="gr-btn fc-know" data-act="know" hidden>Know it</button>'
            + '</div>'
            + '<p class="fc-source" hidden>Taught in: <a href="#"></a></p>'
            + '<p class="fc-keys" id="fcKeys">Keyboard: Space or Enter flips the card, K marks Know it, L marks Still learning, and the arrow keys move between cards.</p>'
            + '</div>'
            + '<div class="fc-done" tabindex="-1" hidden>'
            + '<h3>Pass complete</h3><p class="fc-done-text"></p>'
            + '<div class="fc-actions">'
            + '<button type="button" class="gr-btn gr-btn-primary" data-act="missed"></button>'
            + '<button type="button" class="gr-btn gr-btn-ghost" data-act="restart">Start the deck again</button>'
            + '</div></div>'
            + '<p class="fc-sr" aria-live="polite"></p>';

        var q = function (sel) { return app.querySelector(sel); };
        var card = q('.fc-card');
        var front = q('.fc-front');
        var back = q('.fc-back');
        var session = q('.fc-session');
        var done = q('.fc-done');
        var live = q('.fc-sr');
        var source = q('.fc-source');
        var sourceLink = source.querySelector('a');
        var knowBtn = q('[data-act="know"]');
        var learnBtn = q('[data-act="learning"]');
        var prevBtn = q('[data-act="prev"]');
        var showBtn = q('[data-act="flip"]');

        function deckCards() { return prefs.deck === 'core' ? coreCards : data.cards; }
        function knownIn(list) { return list.filter(function (c) { return marks[c.id] === 'k'; }).length; }

        function shuffled(list) {
            var a = list.slice();
            for (var i = a.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var t = a[i]; a[i] = a[j]; a[j] = t;
            }
            return a;
        }

        function syncControls() {
            app.querySelectorAll('[data-deck]').forEach(function (b) {
                b.setAttribute('aria-pressed', b.getAttribute('data-deck') === prefs.deck ? 'true' : 'false');
                if (b.getAttribute('data-deck') === 'core') b.disabled = !coreCards.length;
            });
            q('[data-opt="reverse"]').checked = !!prefs.reverse;
            q('[data-opt="shuffle"]').checked = !!prefs.shuffle;
        }

        function updateMeter() {
            var list = deckCards();
            var known = knownIn(list);
            q('.fc-meter-bar').style.width = (list.length ? (known / list.length) * 100 : 0) + '%';
            var text = known + ' of ' + list.length + ' known in this deck';
            if (!done.hidden) { q('.fc-status').textContent = text + '.'; return; }
            var where = (reviewingMissed ? 'Missed card ' : 'Card ') + (pos + 1) + ' of ' + queue.length;
            var mark = marks[queue[pos].id];
            q('.fc-status').textContent = where + ' \u00b7 ' + known + ' of ' + list.length + ' known' + (mark ? ' \u00b7 last marked ' + (mark === 'k' ? 'Know it' : 'Still learning') : '');
        }

        function setFace(face, label, html, asText) {
            face.querySelector('.fc-label').textContent = label;
            var content = face.querySelector('.fc-content');
            if (asText) content.textContent = html; else content.innerHTML = html;
        }

        function render() {
            var c = queue[pos];
            flipped = false;
            card.classList.remove('is-flipped');
            var tag = c.chapterLabel ? ' \u00b7 ' + c.chapterLabel : '';
            if (prefs.reverse) {
                setFace(front, 'Definition' + tag, c.mdef, false);
                setFace(back, 'Term' + tag, c.term, true);
            } else {
                setFace(front, 'Term' + tag, c.term, true);
                setFace(back, 'Definition' + tag, c.def, false);
            }
            card.classList.toggle('is-reverse', !!prefs.reverse);
            // Keep the term in view on the definition side of a standard card.
            var echo = back.querySelector('.fc-echo');
            echo.textContent = prefs.reverse ? '' : c.term;
            echo.hidden = !!prefs.reverse;
            front.setAttribute('aria-hidden', 'false');
            back.setAttribute('aria-hidden', 'true');
            knowBtn.hidden = true;
            learnBtn.hidden = true;
            showBtn.hidden = false;
            prevBtn.disabled = pos === 0;
            source.hidden = true;
            sourceLink.textContent = c.sec.label;
            sourceLink.textContent = (c.chapterLabel ? c.chapterLabel + ': ' : '') + c.sec.label;
            sourceLink.href = (c.url || data.chapterUrl) + (c.sec.id ? '#' + c.sec.id : '');
            updateMeter();
        }

        function flip() {
            flipped = !flipped;
            card.classList.toggle('is-flipped', flipped);
            front.setAttribute('aria-hidden', flipped ? 'true' : 'false');
            back.setAttribute('aria-hidden', flipped ? 'false' : 'true');
            knowBtn.hidden = !flipped;
            learnBtn.hidden = !flipped;
            showBtn.hidden = flipped;
            if (flipped) {
                source.hidden = false;
                live.textContent = back.querySelector('.fc-label').textContent + ': ' + back.querySelector('.fc-content').textContent;
            } else {
                live.textContent = '';
            }
        }

        function start(list, missed) {
            reviewingMissed = !!missed;
            queue = prefs.shuffle ? shuffled(list) : list.slice();
            pos = 0;
            done.hidden = true;
            session.hidden = false;
            render();
        }

        function startDeck() { start(deckCards(), false); }

        function showDone() {
            var list = deckCards();
            var missed = list.filter(function (c) { return marks[c.id] === 'l'; });
            session.hidden = true;
            done.hidden = false;
            var known = knownIn(list);
            q('.fc-done-text').textContent = 'You know ' + known + ' of ' + list.length + ' cards in this deck. '
                + (missed.length
                    ? plural(missed.length, 'card is', 'cards are') + ' marked Still learning.'
                    : (known === list.length ? 'Every card in this deck is marked Know it.' : 'Unmarked cards stay in the deck for your next pass.'));
            var missedBtn = q('[data-act="missed"]');
            missedBtn.hidden = !missed.length;
            missedBtn.textContent = 'Review missed cards (' + missed.length + ')';
            updateMeter();
            done.focus();
        }

        function go(step) {
            if (pos + step < 0) return;
            if (pos + step >= queue.length) { showDone(); return; }
            pos += step;
            render();
        }

        function mark(value) {
            if (!flipped) return;
            marks[queue[pos].id] = value;
            save(chapter + ':cards', marks);
            saveSummary();
            go(1);
            if (done.hidden) card.focus();
        }

        card.addEventListener('click', flip);
        app.addEventListener('click', function (e) {
            var t = e.target.closest('button');
            if (!t || !app.contains(t)) return;
            var deck = t.getAttribute('data-deck');
            if (deck) { prefs.deck = deck; save('prefs', prefs); syncControls(); startDeck(); return; }
            switch (t.getAttribute('data-act')) {
                case 'flip': flip(); card.focus(); break;
                case 'know': mark('k'); break;
                case 'learning': mark('l'); break;
                case 'prev': go(-1); break;
                case 'next': go(1); break;
                case 'restart': startDeck(); card.focus(); break;
                case 'missed':
                    start(deckCards().filter(function (c) { return marks[c.id] === 'l'; }), true);
                    card.focus();
                    break;
                default: break;
            }
        });
        app.addEventListener('change', function (e) {
            var opt = e.target.getAttribute('data-opt');
            if (!opt) return;
            prefs[opt] = e.target.checked;
            save('prefs', prefs);
            if (opt === 'shuffle') startDeck();
            else if (done.hidden) render();
        });
        app.addEventListener('keydown', function (e) {
            if (e.altKey || e.ctrlKey || e.metaKey) return;
            if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || !done.hidden) return;
            var k = e.key.toLowerCase();
            if (k === 'k') mark('k');
            else if (k === 'l') mark('l');
            else if (e.key === 'ArrowRight') { go(1); if (done.hidden) card.focus(); }
            else if (e.key === 'ArrowLeft') { go(-1); card.focus(); }
            else return;
            e.preventDefault();
        });

        if (data.singleDeck) { prefs.deck = 'all'; q('.fc-seg').hidden = true; }
        syncControls();
        startDeck();
    }

    // ---- tabs ----------------------------------------------------------------
    // Without JavaScript every panel shows in order. With it, one panel shows
    // at a time; the URL hash (#practice, #term-list, ...) selects a panel.
    var selectTab = function () {};
    function initTabs() {
        var list = document.querySelector('.study-tabs');
        if (!list) return;
        var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
        var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
        selectTab = function (id, focus, initial) {
            var idx = tabs.findIndex(function (t) { return t.getAttribute('aria-controls') === id; });
            if (idx < 0) idx = 0;
            tabs.forEach(function (t, i) {
                var on = i === idx;
                t.setAttribute('aria-selected', on ? 'true' : 'false');
                t.tabIndex = on ? 0 : -1;
                panels[i].hidden = !on;
            });
            if (focus) tabs[idx].focus();
            // On first load the address is left alone: writing a hash before the
            // load finishes makes the browser jump to that panel.
            if (!initial && history.replaceState) history.replaceState(null, '', '#' + tabs[idx].getAttribute('aria-controls'));
        };
        tabs.forEach(function (t, i) {
            t.addEventListener('click', function () { selectTab(t.getAttribute('aria-controls')); });
            t.addEventListener('keydown', function (e) {
                var j = null;
                if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
                else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
                else if (e.key === 'Home') j = 0;
                else if (e.key === 'End') j = tabs.length - 1;
                if (j === null) return;
                e.preventDefault();
                selectTab(tabs[j].getAttribute('aria-controls'), true);
            });
        });
        list.hidden = false;
        selectTab((location.hash || '').slice(1) || tabs[0].getAttribute('aria-controls'), false, true);
    }

    // ---- progress strip, More menu, print, reset ------------------------------
    function initDash() {
        var dash = document.getElementById('studyDash');
        if (!dash) return;
        dash.hidden = false;
        var more = dash.querySelector('.study-more');
        document.getElementById('startCards').addEventListener('click', function () {
            selectTab('flashcards');
            var card = document.querySelector('.fc-card');
            if (card) { card.scrollIntoView({ block: 'center' }); card.focus({ preventScroll: true }); }
        });
        var all = document.getElementById('studyPrintAll');
        all.addEventListener('change', function () { document.documentElement.classList.toggle('print-all-terms', all.checked); });
        document.getElementById('studyPrint').addEventListener('click', function () { more.open = false; window.print(); });
        document.getElementById('studyReset').addEventListener('click', function () {
            if (!window.confirm('Clear your flashcard, practice, quiz, and objective progress for this chapter?')) return;
            ['cards', 'objectives', 'practice', 'quiz', 'summary'].forEach(function (k) {
                try { localStorage.removeItem(PREFIX + chapter + ':' + k); } catch (e) { /* private mode */ }
            });
            location.reload();
        });
        document.addEventListener('click', function (e) { if (more.open && !more.contains(e.target)) more.open = false; });
        more.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && more.open) { more.open = false; more.querySelector('summary').focus(); }
        });
    }

    // ---- practice problems ------------------------------------------------------
    function initPractice() {
        var items = Array.prototype.slice.call(document.querySelectorAll('.pp-item[data-id]'));
        if (!items.length || !chapter) return;
        var choices = [['right', 'My answer matched'], ['again', 'Review again']];
        items.forEach(function (item) {
            var id = item.getAttribute('data-id');
            var group = document.createElement('div');
            group.className = 'pp-mark';
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', 'How did your attempt compare?');
            group.innerHTML = '<span class="pp-mark-label">How did your attempt compare?</span>';
            function render() {
                var s = practiceState[id];
                item.classList.toggle('is-right', s === 'right');
                item.classList.toggle('is-again', s === 'again');
                group.querySelectorAll('button').forEach(function (b) {
                    b.setAttribute('aria-pressed', b.getAttribute('data-state') === s ? 'true' : 'false');
                });
            }
            choices.forEach(function (c) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'obj-btn pp-' + c[0];
                b.setAttribute('data-state', c[0]);
                b.textContent = c[1];
                b.addEventListener('click', function () {
                    if (practiceState[id] === c[0]) delete practiceState[id];
                    else practiceState[id] = c[0];
                    save(chapter + ':practice', practiceState);
                    render();
                    saveSummary();
                });
                group.appendChild(b);
            });
            item.querySelector('.pp-answer-body').appendChild(group);
            render();
        });
    }

    // ---- quiz engine ---------------------------------------------------------------
    // One question at a time with feedback on every option; options are always
    // shuffled. Used by the chapter quiz and the final guide's mixed quiz.
    var letters = 'ABCDEF';
    function shuffled(list) {
        var a = list.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }
    var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };

    // opts: link(it) -> href; label(it) -> text; missedMeta(it) -> html;
    // onComplete(score, run) -> extra html for a full run; breakdown(run) -> html;
    // retake() -> items for a new full run; retakeLabel.
    function runQuiz(app, opts) {
        var run = null;

        function start(items, full) {
            run = {
                items: items.map(function (it) {
                    return { it: it, order: shuffled(it.options.map(function (_, j) { return j; })) };
                }),
                pos: 0,
                results: {},
                full: full,
            };
            show();
        }

        function show() {
            var it = run.items[run.pos].it;
            var multi = it.type === 'ms';
            var opts2 = run.items[run.pos].order.map(function (j, k) {
                return '<li><label class="qz-opt"><input type="' + (multi ? 'checkbox' : 'radio') + '" name="qz-' + it.id + '" value="' + j + '">'
                    + '<span class="qz-letter" aria-hidden="true">' + letters[k] + '</span><span class="qz-text">' + it.options[j].html + '</span></label>'
                    + '<p class="qz-fb" hidden></p></li>';
            }).join('');
            app.innerHTML = '<p class="fc-status">Question ' + (run.pos + 1) + ' of ' + run.items.length + (run.full ? '' : ' (missed questions)')
                + (opts.tag ? ' \u00b7 ' + esc(opts.tag(it)) : '') + '</p>'
                + '<fieldset class="qz-q" data-id="' + it.id + '"><legend class="qz-stem">' + it.stem + '</legend>'
                + (multi ? '<p class="qz-hint">Select all that apply.</p>' : '')
                + '<ol class="qz-options">' + opts2 + '</ol></fieldset>'
                + '<p class="qz-result" aria-live="polite"></p>'
                + '<p class="qz-src" hidden><a href="' + opts.link(it) + '">' + esc(opts.label(it)) + '</a></p>'
                + '<div class="fc-actions"><button type="button" class="gr-btn gr-btn-primary" data-qz="check" disabled>Check answer</button>'
                + '<button type="button" class="gr-btn gr-btn-primary" data-qz="next" hidden>' + (run.pos + 1 < run.items.length ? 'Next question' : 'See results') + '</button></div>';
            app.querySelectorAll('input').forEach(function (inp) {
                inp.addEventListener('change', function () {
                    app.querySelector('[data-qz="check"]').disabled = !app.querySelector('input:checked');
                });
            });
            app.querySelector('[data-qz="check"]').addEventListener('click', check);
            app.querySelector('[data-qz="next"]').addEventListener('click', function () {
                run.pos += 1;
                if (run.pos < run.items.length) { show(); focusStem(); } else results();
            });
        }

        function focusStem() {
            var legend = app.querySelector('.qz-stem');
            if (legend) { legend.tabIndex = -1; legend.focus(); }
        }

        function check() {
            var it = run.items[run.pos].it;
            var chosen = [];
            app.querySelectorAll('input').forEach(function (inp) {
                var j = Number(inp.value);
                var o = it.options[j];
                var li = inp.closest('li');
                var fb = li.querySelector('.qz-fb');
                inp.disabled = true;
                if (inp.checked) chosen.push(j);
                li.classList.toggle('is-correct', o.correct);
                li.classList.toggle('is-wrong', inp.checked && !o.correct);
                if (inp.checked || o.correct) { fb.innerHTML = o.feedback; fb.hidden = false; }
            });
            var ok = it.options.every(function (o, j) { return o.correct === (chosen.indexOf(j) >= 0); });
            run.results[it.id] = ok;
            var res = app.querySelector('.qz-result');
            res.textContent = ok ? 'Correct.' : (it.type === 'ms' ? 'Not quite: the correct options are marked.' : 'Not correct: the correct option is marked.');
            res.className = 'qz-result ' + (ok ? 'is-correct' : 'is-wrong');
            app.querySelector('.qz-src').hidden = false;
            app.querySelector('[data-qz="check"]').hidden = true;
            var next = app.querySelector('[data-qz="next"]');
            next.hidden = false;
            next.focus();
        }

        function results() {
            var score = Object.keys(run.results).filter(function (id) { return run.results[id]; }).length;
            var missed = run.items.map(function (x) { return x.it; }).filter(function (it) { return !run.results[it.id]; });
            var extra = run.full && opts.onComplete ? opts.onComplete(score, run) : '';
            var list = missed.map(function (it) {
                return '<li>' + it.stem + '<br><span class="qz-meta">' + opts.missedMeta(it) + '</span></li>';
            }).join('');
            app.innerHTML = '<div class="fc-done qz-done" tabindex="-1"><h3>' + (run.full ? 'Quiz complete' : 'Review complete') + '</h3>'
                + '<p class="qz-score">' + score + ' of ' + run.items.length + ' correct' + extra + '</p>'
                + (run.full && opts.breakdown ? opts.breakdown(run) : '')
                + (missed.length ? '<p>Questions to review:</p><ol class="qz-missed">' + list + '</ol>' : '<p>Every question was answered correctly.</p>')
                + '<div class="fc-actions">'
                + (missed.length ? '<button type="button" class="gr-btn gr-btn-primary" data-qz="missed">Retry the ' + missed.length + ' missed</button>' : '')
                + '<button type="button" class="gr-btn gr-btn-ghost" data-qz="retake">' + opts.retakeLabel + '</button></div></div>';
            app.querySelector('.qz-done').focus();
            var m = app.querySelector('[data-qz="missed"]');
            if (m) m.addEventListener('click', function () { start(shuffled(missed), false); focusStem(); });
            app.querySelector('[data-qz="retake"]').addEventListener('click', function () { start(opts.retake(), true); focusStem(); });
        }

        return { start: start };
    }

    // ---- chapter practice quiz ------------------------------------------------------
    var quizState = chapter ? load(chapter + ':quiz', {}) : {};
    function initQuiz() {
        var app = document.getElementById('quizApp');
        var el = document.getElementById('quizData');
        if (!app || !el || !chapter) return;
        var qd;
        try { qd = JSON.parse(el.textContent); } catch (e) { return; }
        document.getElementById('quizStatic').hidden = true;
        var href = function (it) { return qd.chapterUrl + (it.sec.id ? '#' + it.sec.id : ''); };
        runQuiz(app, {
            link: href,
            label: function (it) { return 'Review in the chapter: ' + it.sec.label; },
            missedMeta: function (it) {
                return 'Objective ' + it.objective + ': ' + esc((qd.objectives[it.objective - 1] || '').replace(/\.\s*$/, ''))
                    + '. <a href="' + href(it) + '">Review in the chapter</a>';
            },
            onComplete: function (score) {
                quizState.last = score;
                quizState.total = qd.items.length;
                quizState.best = Math.max(quizState.best || 0, score);
                quizState.attempts = (quizState.attempts || 0) + 1;
                save(chapter + ':quiz', quizState);
                saveSummary();
                return ' \u00b7 best ' + quizState.best + ' of ' + quizState.total;
            },
            retake: function () { return shuffled(qd.items); },
            retakeLabel: 'Retake the full quiz in a new order',
        }).start(qd.items, true);
    }


    // ---- final guide: mixed quiz and progress ----------------------------------------
    function initFinal() {
        var el = document.getElementById('finalData');
        if (!el) return;
        var fd;
        try { fd = JSON.parse(el.textContent); } catch (e) { return; }
        var byNum = {};
        fd.chapters.forEach(function (c) { byNum[c.num] = c; });

        var app = document.getElementById('mixedApp');
        var form = document.getElementById('mixedSetup');
        if (app && form) {
            form.hidden = false;
            var mixed = load('final:mixed', {});
            var chosen = function () {
                var nums = [];
                form.querySelectorAll('input[name="chapter"]:checked').forEach(function (b) { nums.push(Number(b.value)); });
                return nums;
            };
            var size = function () {
                var v = form.querySelector('input[name="length"]:checked').value;
                return v === 'all' ? Infinity : Number(v);
            };
            // Round-robin across chapters so every selected chapter is represented.
            var draw = function () {
                var pools = chosen().map(function (n) { return shuffled(fd.items.filter(function (it) { return it.ch === n; })); })
                    .filter(function (p) { return p.length; });
                pools = shuffled(pools);
                var out = [];
                var limit = size();
                while (out.length < limit && pools.some(function (p) { return p.length; })) {
                    pools.forEach(function (p) { if (p.length && out.length < limit) out.push(p.pop()); });
                }
                return shuffled(out);
            };
            var href = function (it) { return byNum[it.ch].url + (it.sec.id ? '#' + it.sec.id : ''); };
            var quiz = runQuiz(app, {
                tag: function (it) { return 'Chapter ' + it.ch; },
                link: href,
                label: function (it) { return 'Review in Chapter ' + it.ch + ': ' + it.sec.label; },
                missedMeta: function (it) {
                    return 'Chapter ' + it.ch + ': ' + esc(byNum[it.ch].title) + '. <a href="' + href(it) + '">Review the section</a> or <a href="' + byNum[it.ch].review + '#quiz">take the chapter quiz</a>';
                },
                onComplete: function (score, run) {
                    var pct = Math.round(100 * score / run.items.length);
                    mixed.last = pct;
                    mixed.best = Math.max(mixed.best || 0, pct);
                    mixed.attempts = (mixed.attempts || 0) + 1;
                    save('final:mixed', mixed);
                    renderProgress();
                    return ' (' + pct + ' percent) \u00b7 best ' + mixed.best + ' percent';
                },
                breakdown: function (run) {
                    var tally = {};
                    run.items.forEach(function (x) {
                        var t = tally[x.it.ch] || (tally[x.it.ch] = [0, 0]);
                        t[1] += 1;
                        if (run.results[x.it.id]) t[0] += 1;
                    });
                    var rows = Object.keys(tally).map(Number).sort(function (a, b) { return a - b; }).map(function (n) {
                        var t = tally[n];
                        return '<tr' + (t[0] < t[1] ? ' class="is-weak"' : '') + '><td><a href="' + byNum[n].review + '">Chapter ' + n + '</a></td><td>' + t[0] + ' of ' + t[1] + '</td></tr>';
                    }).join('');
                    return '<div class="table-wrap"><table class="mixed-breakdown"><thead><tr><th scope="col">Chapter</th><th scope="col">Correct</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
                },
                retake: draw,
                retakeLabel: 'New mixed quiz with the same settings',
            });
            var startBtn = document.getElementById('mixedStart');
            var syncStart = function () {
                var n = chosen().length;
                startBtn.disabled = !n;
                var count = fd.items.filter(function (it) { return chosen().indexOf(it.ch) >= 0; }).length;
                document.getElementById('mixedCount').textContent = n
                    ? Math.min(size(), count) + ' questions from ' + n + ' chapter' + (n === 1 ? '' : 's')
                    : 'Choose at least one chapter.';
            };
            // Group checkboxes select their chapters; they show a partial state
            // when only some of their chapters are chosen.
            var syncGroups = function () {
                form.querySelectorAll('[data-group-toggle]').forEach(function (g) {
                    var kids = form.querySelectorAll('input[name="chapter"][data-group="' + g.getAttribute('data-group-toggle') + '"]');
                    var on = Array.prototype.filter.call(kids, function (k) { return k.checked; }).length;
                    g.checked = on === kids.length;
                    g.indeterminate = on > 0 && on < kids.length;
                });
            };
            form.addEventListener('change', function (e) {
                var gid = e.target.getAttribute('data-group-toggle');
                if (gid !== null) {
                    form.querySelectorAll('input[name="chapter"][data-group="' + gid + '"]').forEach(function (k) { k.checked = e.target.checked; });
                }
                syncGroups();
                syncStart();
            });
            form.querySelectorAll('[data-select]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var on = btn.getAttribute('data-select') === 'all';
                    form.querySelectorAll('input[name="chapter"]').forEach(function (k) { k.checked = on; });
                    syncGroups();
                    syncStart();
                });
            });
            // Browsers may restore earlier checkbox states on reload.
            syncGroups();
            syncStart();
            startBtn.addEventListener('click', function () {
                app.hidden = false;
                quiz.start(draw(), true);
                var legend = app.querySelector('.qz-stem');
                if (legend) { legend.tabIndex = -1; legend.focus(); }
            });
        }

        function renderProgress() {
            var body = document.getElementById('progressBody');
            if (!body) return;
            var rows = fd.chapters.map(function (c) {
                var s = load(c.slug + ':summary', null) || {};
                var q = load(c.slug + ':quiz', null);
                var pct = q && q.total ? Math.round(100 * q.best / q.total) : null;
                return { c: c, s: s, q: q, pct: pct };
            });
            var tried = rows.filter(function (r) { return r.pct !== null; }).sort(function (a, b) { return a.pct - b.pct; });
            var weak = tried.slice(0, 3).filter(function (r) { return r.pct < 80; }).map(function (r) { return r.c.num; });
            body.innerHTML = rows.map(function (r) {
                var core = r.s.core ? (r.s.known || 0) + ' of ' + r.s.core : 'Not started';
                var quiz = r.pct === null ? 'Not taken' : r.q.best + ' of ' + r.q.total + ' (' + r.pct + '%)';
                var obj = r.s.objectives ? (r.s.got || 0) + ' of ' + r.s.objectives : 'Not started';
                return '<tr' + (weak.indexOf(r.c.num) >= 0 ? ' class="is-weak"' : '') + '><td><a href="' + r.c.review + '">' + r.c.num + '. ' + esc(r.c.title) + '</a></td><td>' + core + '</td><td>' + quiz + '</td><td>' + obj + '</td></tr>';
            }).join('');
            var note = document.getElementById('progressNote');
            var mixed = load('final:mixed', {});
            note.textContent = (weak.length ? 'Focus first on ' + weak.map(function (n) { return 'Chapter ' + n; }).join(', ') + ', your lowest chapter quiz scores. ' : 'Take each chapter quiz to see which chapters need the most review. ')
                + (mixed.attempts ? 'Best mixed quiz: ' + mixed.best + ' percent.' : '');
        }
        renderProgress();
    }

    // ---- hub progress --------------------------------------------------------
    // Share of the review completed: the mean over the activities the chapter has.
    function progressShare(s) {
        var parts = [];
        if (s.core) parts.push((s.known || 0) / s.core);
        if (s.problems) parts.push((s.solved || 0) / s.problems);
        if (s.quizTotal) parts.push((s.quizBest || 0) / s.quizTotal);
        if (s.objectives) parts.push((s.got || 0) / s.objectives);
        return parts.length ? parts.reduce(function (x, y) { return x + y; }, 0) / parts.length : 0;
    }
    function started(s) { return s && (s.known || s.got || s.solved || s.quizBest != null); }
    function progressText(s) {
        var parts = [s.known + ' of ' + s.core + ' Core terms'];
        if (s.problems) parts.push((s.solved || 0) + ' of ' + s.problems + ' problems');
        if (s.quizTotal && s.quizBest != null) parts.push('quiz ' + s.quizBest + ' of ' + s.quizTotal);
        parts.push(s.got + ' of ' + s.objectives + ' objectives');
        return parts.join(' \u00b7 ');
    }

    // Review pages record themselves so the hub can offer "Continue".
    function trackReview() {
        if (!chapter || !/^ch\d\d$/.test(chapter)) return;
        var title = document.querySelector('.study-subtitle a');
        save('lastReview', { slug: chapter, title: title ? title.textContent : '', h1: (document.querySelector('h1') || {}).textContent || '' });
    }

    function initHub() {
        document.querySelectorAll('[data-study-progress]').forEach(function (el) {
            var slug = el.getAttribute('data-study-progress');
            var s = load(slug + ':summary', null);
            var bar = document.querySelector('[data-study-bar="' + slug + '"]');
            if (!started(s)) { el.textContent = 'Not started'; return; }
            el.textContent = progressText(s);
            el.classList.add('has-progress');
            if (bar) bar.style.width = Math.round(100 * progressShare(s)) + '%';
        });
        var box = document.getElementById('studyContinue');
        var last = load('lastReview', null);
        if (box && last && last.slug) {
            var s = load(last.slug + ':summary', null);
            document.getElementById('continueTitle').textContent = last.h1 + (last.title ? ': ' + last.title : '');
            document.getElementById('continueMeta').textContent = started(s) ? progressText(s) : 'Not started yet.';
            var link = document.getElementById('continueLink');
            link.href = last.slug + '-review.html';
            link.textContent = 'Continue ' + last.h1.replace(/ review$/, '').replace(/^Chapter/, 'Chapter') + ' review';
            box.hidden = false;
        }
    }

    function init() {
        initTabs();
        initDash();
        initObjectives();
        initPractice();
        initQuiz();
        initFlashcards();
        initFinal();
        initHub();
        trackReview();
        saveSummary();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
