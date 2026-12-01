// "in the books": the year-in-review page. Name, route and copy live in
// in-the-books-config.js; reading the backup and the numbers live in
// in-the-books-stats.js. This file is the page.
//
// Privacy: the backup is read with FileReader, right here. Nothing is
// fetched or sent (the page's CSP has connect-src 'none'), there are no
// analytics and no external scripts, and every string from the file goes
// into the page through textContent only. A share link carries just the
// computed numbers, in the URL fragment, which browsers never send.
(function () {
    'use strict';

    var CFG = window.YEAR_REVIEW;
    var C = CFG.copy;
    var Y = window.LiftbookYear;
    var NOW_YEAR = new Date().getFullYear();
    var MAX_BYTES = 25 * 1024 * 1024;
    var IN_APP_BROWSER = /Twitter|Instagram|FBAN|FBAV|Snapchat|LinkedInApp|musical_ly|BytedanceWebview|Line\//i;
    var FONT = 'system-ui, -apple-system, "SF Pro Display", "Helvetica Neue", Helvetica, Arial, sans-serif';
    var DARK = { paper: '#1c1c1e', surface: '#2c2c2e', text: '#f2f2f2', strong: '#d6d6d6', secondary: '#a0a0a5', line: '#3a3a3c', rule: '#252527', demo: '#ffcc66' };

    function $(id) { return document.getElementById(id); }
    function setText(id, text) { $(id).textContent = text; }
    function fill(template, values) {
        return String(template).replace(/\{(\w+)\}/g, function (all, key) {
            return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : all;
        });
    }
    function nameFor(year) { return fill(CFG.name, { year: year }); }
    function num(n) { return Number(n).toLocaleString('en-US'); }
    function plural(n, one) { return num(n) + ' ' + (n === 1 ? one : one + 's'); }
    function dayLabel(iso, long) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
        if (!m) return iso;
        var month = Y.MONTHS[Number(m[2]) - 1];
        return (long ? month : month.slice(0, 3)) + ' ' + Number(m[3]);
    }
    function heaviestValue(h) { return h.reps ? h.weight + ' × ' + h.reps : h.weight; }

    // --- static copy ---------------------------------------------------------
    var storeHref = '/get?ct=' + encodeURIComponent(CFG.appStoreCt);
    $('nav-get').href = storeHref;
    $('get-btn').href = storeHref;
    setText('year', String(NOW_YEAR));
    setText('intro-text', C.intro);
    if (C.stepsTitle) { setText('steps-title', C.stepsTitle); $('steps-title').hidden = false; }
    C.steps.forEach(function (step) {
        var li = document.createElement('li');
        li.textContent = step;
        $('steps').appendChild(li);
    });
    setText('pick', C.pick);
    setText('drop-note', C.drop);
    setText('privacy', C.privacy);
    setText('demo-link', C.demoLink);
    setText('open-app', C.openApp);
    setText('reading', C.reading);
    setText('error-again', C.tryAgain);
    setText('empty-again', C.tryAgain);
    setText('share-title', C.shareTitle);
    setText('cap-story', C.shareStory);
    setText('cap-post', C.sharePost);
    ['share-story', 'share-post'].forEach(function (id) { setText(id, C.shareButton); });
    ['save-story', 'save-post'].forEach(function (id) { setText(id, C.saveButton); });
    setText('copy-title', C.copyTitle);
    setText('copy-btn', C.copyButton);
    setText('copy-link', C.copyLinkButton);
    setText('copy-link-note', C.copyLinkNote);
    setText('start-over', C.startOver);
    setText('get-note', C.getAppNote);

    // liftbook:// is the app's own URL scheme (Info.plist); its root opens the
    // lift list, where "back up" is. Only offered on iPhone/iPad in a real
    // browser — social apps' built-in browsers block custom schemes.
    var ua = navigator.userAgent || '';
    var isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    $('open-app').hidden = !(isIOS && !IN_APP_BROWSER.test(ua));

    // --- states --------------------------------------------------------------
    var PANELS = ['intro', 'reading', 'error', 'empty', 'recap'];
    var current = null; // { lifts, exportedAt, demo, years }
    var shown = null;   // the stats on screen

    function show(panel, opts) {
        opts = opts || {};
        PANELS.forEach(function (p) { $(p).hidden = p !== panel; });
        var banner = $('banner');
        banner.className = 'itb-banner' + (opts.demo ? ' demo' : '');
        banner.textContent = opts.demo ? C.demoBanner : opts.shared ? C.sharedBanner : '';
        banner.hidden = !(opts.demo || opts.shared);
        var year = opts.year || CFG.year || NOW_YEAR;
        setText('title', nameFor(year));
        document.title = nameFor(year) + ' – Liftbook';
        setText('kicker', panel === 'intro' ? C.kicker : '');
        $('kicker').hidden = panel !== 'intro';
        $('get').hidden = !(opts.shared || panel === 'recap');
        window.scrollTo(0, 0);
    }

    function clearHash() {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    }

    function startOver() {
        current = null;
        shown = null;
        $('file').value = '';
        clearHash();
        show('intro');
    }

    function showError(title, body) {
        setText('error-title', title);
        setText('error-body', body || '');
        show('error');
    }

    // --- reading a file --------------------------------------------------------
    function readFile(file) {
        if (!file) return;
        clearHash();
        if (file.size > MAX_BYTES) return showError(C.errorTooBig, C.errorUnreadableBody);
        show('reading');
        var reader = new FileReader();
        reader.onerror = function () { showError(C.errorUnreadable, C.errorUnreadableBody); };
        reader.onload = function () { loadText(String(reader.result), false); };
        reader.readAsText(file);
    }

    function loadText(text, demo) {
        var backup;
        try {
            backup = Y.parseBackup(text);
        } catch (e) {
            // the app's two refusals; nothing half-read is ever shown
            if (e && e.reason === 'newer') return showError(C.errorNewer, C.errorNewerBody);
            return showError(C.errorUnreadable, C.errorUnreadableBody);
        }
        var years = Y.yearsInFile(backup.lifts, NOW_YEAR);
        current = { lifts: backup.lifts, exportedAt: backup.exportedAt, demo: demo, years: years.years };
        showYear(CFG.year || years.pick);
    }

    function yearButtons(containerId, except) {
        var box = $(containerId);
        box.textContent = '';
        var others = current.years.filter(function (y) { return y !== except; });
        if (!others.length) { box.hidden = true; return; }
        box.hidden = false;
        var label = document.createElement('span');
        label.className = 'itb-muted';
        label.textContent = C.otherYears;
        box.appendChild(label);
        others.forEach(function (y) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'itb-btn ghost small';
            b.textContent = String(y);
            b.addEventListener('click', function () { showYear(y); });
            box.appendChild(b);
        });
    }

    function showYear(year) {
        var stats = Y.computeStats(current.lifts, year);
        if (stats.totalInFile === 0) {
            setText('empty-title', C.emptyNoLifts);
            setText('empty-body', '');
            $('empty-years').hidden = true;
            return show('empty', { demo: current.demo, year: year });
        }
        if (stats.lifts === 0) {
            setText('empty-title', fill(C.emptyNoYear, { year: year }));
            setText('empty-body', stats.fileFirst
                ? fill(C.emptyNoYearBody, { count: plural(stats.totalInFile, 'lift'), first: stats.fileFirst, last: stats.fileLast })
                : fill(C.emptyNoYearNoDates, { count: plural(stats.totalInFile, 'lift') }));
            yearButtons('empty-years', year);
            return show('empty', { demo: current.demo, year: year });
        }
        var notes = [];
        if (stats.noDate) notes.push(fill(C.skippedNoDate, { count: plural(stats.noDate, 'lift') }));
        if (current.exportedAt && /^\d{4}-\d{2}-\d{2}/.test(current.exportedAt)) {
            notes.push(fill(C.exportedOn, { date: dayLabel(current.exportedAt, true) + ', ' + current.exportedAt.slice(0, 4) }));
        }
        yearButtons('years', year);
        renderRecap(stats, { demo: current.demo, notes: notes.join(' ') });
    }

    // --- the recap -----------------------------------------------------------
    // [label, value, detail, wide, note] for each stat the numbers support
    function statRows(s) {
        var rows = [[C.statLifts, num(s.lifts), '', false]];
        if (s.sets) rows.push([C.statSets, num(s.sets), '', false]);
        if (s.movement) rows.push([C.statMovement, s.movement.name, fill(C.statMovementDetail, { count: plural(s.movement.lifts, 'lift') }), true]);
        if (s.month) rows.push([C.statMonth, s.month.name, fill(C.statMonthDetail, { count: plural(s.month.lifts, 'lift') }), false]);
        if (s.first) rows.push([C.statFirst, dayLabel(s.first.date, false), s.first.title || '', false]);
        if (s.heaviest) rows.push([C.statHeaviest, heaviestValue(s.heaviest), s.heaviest.movement || '', true, C.statHeaviestNote]);
        // two small tiles side by side; a lone small one goes wide
        var small = rows.filter(function (r) { return !r[3]; }).length;
        if (small % 2 === 1) {
            for (var i = rows.length - 1; i >= 0; i--) if (!rows[i][3]) { rows[i] = rows[i].slice(); rows[i][3] = true; break; }
        }
        return rows;
    }

    function renderRecap(stats, opts) {
        shown = { stats: stats, demo: !!opts.demo, shared: !!opts.shared };
        var tiles = $('tiles');
        tiles.textContent = '';
        statRows(stats).forEach(function (r) {
            var tile = document.createElement('div');
            tile.className = 'itb-tile' + (r[3] ? ' wide' : '');
            var label = document.createElement('p');
            label.className = 'itb-tile-label';
            label.textContent = r[0];
            var value = document.createElement('p');
            value.className = 'itb-tile-value';
            value.textContent = r[1];
            tile.appendChild(label);
            tile.appendChild(value);
            if (r[2]) {
                var detail = document.createElement('p');
                detail.className = 'itb-tile-detail';
                detail.textContent = r[2];
                tile.appendChild(detail);
            }
            if (r[4]) {
                var note = document.createElement('p');
                note.className = 'itb-muted';
                note.style.margin = '6px 0 0';
                note.textContent = r[4];
                tile.appendChild(note);
            }
            tiles.appendChild(tile);
        });
        setText('notes', opts.notes || '');
        $('notes').hidden = !opts.notes;
        if (opts.shared) { $('years').hidden = true; }
        $('share-area').hidden = !!opts.shared;
        setText('start-over', opts.shared ? C.makeYours : C.startOver);
        show('recap', { demo: opts.demo, shared: opts.shared, year: stats.year });
        if (!opts.shared) {
            $('copy-text').value = shareText(stats, opts.demo);
            drawCards(stats, opts.demo);
        }
    }

    function shareText(s, demo) {
        var parts = [plural(s.lifts, 'lift')];
        if (s.sets) parts.push(plural(s.sets, 'set'));
        if (s.movement) parts.push('most logged: ' + s.movement.name);
        if (s.month) parts.push('busiest month: ' + s.month.name);
        if (s.heaviest) parts.push('heaviest set: ' + heaviestValue(s.heaviest) + (s.heaviest.movement ? ' ' + s.heaviest.movement : ''));
        var text = fill(C.shareText, { name: nameFor(s.year), year: s.year, list: parts.join(', ') });
        return (demo ? '[demo] ' : '') + text + '\n' + 'liftbookapp.com' + CFG.route;
    }

    function shareLink() {
        return location.origin + CFG.route + '#' + Y.encodeShare(shown.stats, shown.demo);
    }

    // --- share cards (drawn here, on a canvas) ---------------------------------
    var cards = {}; // story / post -> { blob, url }
    var icon = new Image();
    var iconReady = new Promise(function (resolve) {
        icon.onload = resolve;
        icon.onerror = resolve;
        icon.src = '/assets/images/app-icon.png';
    });

    function fitFont(ctx, text, maxWidth, size, min, weight) {
        while (size > min) {
            ctx.font = weight + ' ' + size + 'px ' + FONT;
            if (ctx.measureText(text).width <= maxWidth) return size;
            size -= 2;
        }
        ctx.font = weight + ' ' + min + 'px ' + FONT;
        return min;
    }

    function clipText(ctx, text, maxWidth) {
        if (ctx.measureText(text).width <= maxWidth) return text;
        while (text.length > 1 && ctx.measureText(text + '…').width > maxWidth) text = text.slice(0, -1);
        return text + '…';
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    function drawCard(kind, s, demo) {
        var W = 1080, H = kind === 'story' ? 1920 : 1350;
        var canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        var ctx = canvas.getContext('2d');
        var pad = 88, inner = W - pad * 2;

        ctx.fillStyle = DARK.paper;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = DARK.rule;
        for (var y = 64; y < H; y += 64) ctx.fillRect(0, y, W, 2);
        ctx.textBaseline = 'alphabetic';

        // brand: icon + "Liftbook" (Schoolbell only for the small wordmark)
        var top = kind === 'story' ? 120 : 84;
        if (icon.naturalWidth) {
            ctx.save();
            roundRect(ctx, pad, top, 76, 76, 17);
            ctx.clip();
            ctx.drawImage(icon, pad, top, 76, 76);
            ctx.restore();
        }
        ctx.fillStyle = DARK.strong;
        ctx.font = '50px Schoolbell, ' + FONT;
        ctx.fillText('Liftbook', pad + 96, top + 56);

        if (demo) {
            ctx.font = '700 30px ' + FONT;
            var tag = 'DEMO · made-up lifts';
            var tw = ctx.measureText(tag).width + 40;
            ctx.strokeStyle = DARK.demo;
            ctx.lineWidth = 3;
            roundRect(ctx, W - pad - tw, top + 10, tw, 56, 14);
            ctx.stroke();
            ctx.fillStyle = DARK.demo;
            ctx.fillText(tag, W - pad - tw + 20, top + 49);
        }

        // headline: the name, e.g. "2026" big, then "in the books"
        var name = nameFor(s.year);
        var yearStr = String(s.year);
        var y0 = top + (kind === 'story' ? 330 : 250);
        ctx.fillStyle = DARK.text;
        if (name.indexOf(yearStr) === 0 && name.length > yearStr.length) {
            var big = kind === 'story' ? 250 : 190;
            ctx.font = '800 ' + big + 'px ' + FONT;
            ctx.fillText(yearStr, pad - 8, y0);
            var rest = name.slice(yearStr.length).replace(/^\s+/, '');
            var restSize = fitFont(ctx, rest, inner, kind === 'story' ? 112 : 86, 48, '800');
            y0 += restSize + 14;
            ctx.fillText(rest, pad, y0);
        } else {
            var size = fitFont(ctx, name, inner, kind === 'story' ? 120 : 92, 48, '800');
            ctx.fillText(name, pad, y0);
            y0 += size * 0.3;
        }

        // stats
        var rows = statRows(s);
        var footY = H - (kind === 'story' ? 120 : 84);
        var areaTop = y0 + (kind === 'story' ? 110 : 70);
        var areaBottom = footY - (kind === 'story' ? 90 : 60);

        if (kind === 'story') {
            var rowH = Math.min(205, (areaBottom - areaTop) / rows.length);
            rows.forEach(function (r, i) {
                var ry = areaTop + i * rowH;
                ctx.fillStyle = DARK.line;
                ctx.fillRect(pad, ry, inner, 2);
                ctx.fillStyle = DARK.secondary;
                ctx.font = '500 36px ' + FONT;
                ctx.fillText(r[0], pad, ry + 54);
                ctx.fillStyle = DARK.text;
                fitFont(ctx, r[1], inner, 92, 48, '800');
                ctx.fillText(clipText(ctx, r[1], inner), pad, ry + 148);
                if (r[2]) {
                    ctx.fillStyle = DARK.strong;
                    ctx.font = '500 34px ' + FONT;
                    var vw = ctx.measureText(r[2]).width;
                    ctx.fillText(clipText(ctx, r[2], inner * 0.45), Math.max(pad + inner - Math.min(vw, inner * 0.45), pad + inner * 0.55), ry + 54);
                }
            });
        } else {
            // 4:5 post: a two-column grid
            var cols = 2, gap = 24;
            var cellW = (inner - gap) / cols;
            var cells = rows.slice(0, 6);
            var nRows = Math.ceil(cells.length / cols);
            var cellH = Math.min(230, (areaBottom - areaTop - gap * (nRows - 1)) / nRows);
            cells.forEach(function (r, i) {
                var cx = pad + (i % cols) * (cellW + gap);
                var cy = areaTop + Math.floor(i / cols) * (cellH + gap);
                ctx.fillStyle = DARK.surface;
                roundRect(ctx, cx, cy, cellW, cellH, 24);
                ctx.fill();
                ctx.strokeStyle = DARK.line;
                ctx.lineWidth = 2;
                ctx.stroke();
                var tx = cx + 30, tmax = cellW - 60;
                ctx.fillStyle = DARK.secondary;
                ctx.font = '500 30px ' + FONT;
                ctx.fillText(clipText(ctx, r[0], tmax), tx, cy + 52);
                ctx.fillStyle = DARK.text;
                fitFont(ctx, r[1], tmax, 74, 36, '800');
                ctx.fillText(clipText(ctx, r[1], tmax), tx, cy + cellH * 0.62);
                if (r[2]) {
                    ctx.fillStyle = DARK.strong;
                    ctx.font = '500 28px ' + FONT;
                    ctx.fillText(clipText(ctx, r[2], tmax), tx, cy + cellH - 30);
                }
            });
        }

        ctx.fillStyle = DARK.secondary;
        ctx.font = '500 36px ' + FONT;
        ctx.fillText(C.cardFooter, pad, footY);
        return canvas;
    }

    function drawCards(s, demo) {
        $('img-story').alt = nameFor(s.year) + ' story card';
        $('img-post').alt = nameFor(s.year) + ' post card';
        var fontReady = document.fonts && document.fonts.load ? document.fonts.load('50px Schoolbell').catch(function () {}) : Promise.resolve();
        Promise.all([fontReady, iconReady]).then(function () {
            ['story', 'post'].forEach(function (kind) {
                drawCard(kind, s, demo).toBlob(function (blob) {
                    if (!blob) return;
                    if (cards[kind]) URL.revokeObjectURL(cards[kind].url);
                    cards[kind] = { blob: blob, url: URL.createObjectURL(blob) };
                    $('img-' + kind).src = cards[kind].url;
                }, 'image/png');
            });
        });
    }

    function fileName(kind) {
        var base = nameFor(shown.stats.year).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        return (shown.demo ? 'demo-' : '') + base + '-' + kind + '.png';
    }

    function save(kind) {
        if (!cards[kind]) return;
        var a = document.createElement('a');
        a.href = cards[kind].url;
        a.download = fileName(kind);
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    function share(kind) {
        if (!cards[kind]) return;
        var file = new File([cards[kind].blob], fileName(kind), { type: 'image/png' });
        if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], text: $('copy-text').value }).catch(function (e) {
                if (!e || e.name !== 'AbortError') save(kind);
            });
        } else {
            save(kind);
        }
    }

    function copy(text, button, label) {
        function done() {
            button.textContent = C.copied;
            setTimeout(function () { button.textContent = label; }, 1600);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
        } else {
            fallbackCopy(text);
            done();
        }
    }

    function fallbackCopy(text) {
        var t = document.createElement('textarea');
        t.value = text;
        t.setAttribute('readonly', '');
        t.style.position = 'fixed';
        t.style.opacity = '0';
        document.body.appendChild(t);
        t.select();
        try { document.execCommand('copy'); } catch (e) { /* nothing else to try */ }
        t.remove();
    }

    // --- wiring ----------------------------------------------------------------
    $('file').addEventListener('change', function () { readFile(this.files && this.files[0]); });
    var drop = $('drop');
    ['dragenter', 'dragover'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
        drop.addEventListener(ev, function () { drop.classList.remove('over'); });
    });
    drop.addEventListener('drop', function (e) {
        e.preventDefault();
        readFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    });
    // a file dropped anywhere else shouldn't navigate away from the page
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) {
        e.preventDefault();
        if (!$('intro').hidden) readFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    });

    $('demo-link').addEventListener('click', function () { location.hash = 'demo'; });
    $('error-again').addEventListener('click', startOver);
    $('empty-again').addEventListener('click', startOver);
    $('start-over').addEventListener('click', startOver);
    $('share-story').addEventListener('click', function () { share('story'); });
    $('share-post').addEventListener('click', function () { share('post'); });
    $('save-story').addEventListener('click', function () { save('story'); });
    $('save-post').addEventListener('click', function () { save('post'); });
    $('copy-btn').addEventListener('click', function () { copy($('copy-text').value, this, C.copyButton); });
    $('copy-link').addEventListener('click', function () { copy(shareLink(), this, C.copyLinkButton); });

    function route() {
        var hash = location.hash.replace(/^#/, '');
        if (hash === 'demo') {
            // built in in-the-books-stats.js, never a real file
            var demoYear = CFG.year || NOW_YEAR;
            return loadText(JSON.stringify(Y.demoBackup(demoYear)), true);
        }
        if (hash.indexOf('r1=') === 0) {
            var s = Y.decodeShare(hash, NOW_YEAR);
            if (!s) {
                showError(C.errorLink, C.errorLinkBody);
                $('get').hidden = false;
                return;
            }
            return renderRecap(s, { shared: true, demo: s.demo });
        }
        if (!current || current.demo) { current = null; show('intro'); }
    }
    window.addEventListener('hashchange', route);
    route();
})();
