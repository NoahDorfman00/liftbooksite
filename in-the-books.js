// "in the books": the year-in-review page. Name, route and copy live in
// in-the-books-config.js; reading the backup and the numbers live in
// in-the-books-stats.js. This file is the page.
//
// Privacy: the backup is read with FileReader, right here. Nothing is
// fetched or sent (the page's CSP has connect-src 'none'), there are no
// analytics and no external scripts, and every string from the file goes
// into the page through textContent only. A share link carries just the
// computed stats (numbers, plus the movement names and first lift's title
// they mention), in the URL fragment, which browsers never send.
(function () {
    'use strict';

    var CFG = window.YEAR_REVIEW;
    var C = CFG.copy;
    var Y = window.LiftbookYear;
    var NOW_YEAR = new Date().getFullYear();
    var MAX_BYTES = 25 * 1024 * 1024;
    var IN_APP_BROWSER = /Twitter|Instagram|FBAN|FBAV|Snapchat|LinkedInApp|musical_ly|BytedanceWebview|Line\//i;
    // the app's handwriting, and its colors (liftbook: theme.ts; the cards
    // use the same four the app's share cards do)
    var HAND = 'Schoolbell, "Bradley Hand", "Segoe Print", cursive';
    var THEME = {
        light: { paper: '#fff', ink: '#333', secondary: '#666', rule: '#e0e0e0' },
        dark: { paper: '#1c1c1e', ink: '#d6d6d6', secondary: '#a0a0a5', rule: '#3a3a3c' }
    };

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
    // the local calendar day of an ISO timestamp, as yyyy-mm-dd; null if unreadable
    function savedDay(iso) {
        var d = iso ? new Date(iso) : null;
        if (!d || isNaN(d.getTime())) return null;
        function two(n) { return (n < 10 ? '0' : '') + n; }
        return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    }
    function heaviestValue(h) { return h.reps ? h.weight + ' × ' + h.reps : h.weight; }

    // --- static copy ---------------------------------------------------------
    var storeHref = '/get?ct=' + encodeURIComponent(CFG.appStoreCt);
    $('nav-get').href = storeHref;
    $('get-btn').href = storeHref;
    setText('year', String(NOW_YEAR));
    setText('intro-text', C.intro);
    if (C.stepsTitle) { setText('steps-title', C.stepsTitle); $('steps-title').hidden = false; }
    // A step marked opensApp is a link into the app: liftbook:// is its own
    // URL scheme (Info.plist) and its root opens the lift list, where "back
    // up" is. Only on iPhone/iPad in a real browser — elsewhere there's no
    // app to open, and social apps' built-in browsers block custom schemes —
    // so everywhere else it stays plain text.
    var ua = navigator.userAgent || '';
    var isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var canOpenApp = isIOS && !IN_APP_BROWSER.test(ua);
    C.steps.forEach(function (step) {
        var li = document.createElement('li');
        var text = typeof step === 'string' ? step : step.text;
        if (typeof step !== 'string' && step.opensApp && canOpenApp) {
            var link = document.createElement('a');
            link.href = 'liftbook://';
            link.textContent = text;
            li.appendChild(link);
        } else {
            li.textContent = text;
        }
        $('steps').appendChild(li);
    });
    setText('pick', C.pick);
    setText('drop-note', C.drop);
    setText('privacy', C.privacy);
    setText('demo-link', C.demoLink);
    setText('reading', C.reading);
    setText('error-again', C.tryAgain);
    setText('empty-again', C.tryAgain);
    setText('share-title', C.shareTitle);
    setText('cap-story', C.shareStory);
    setText('cap-post', C.sharePost);
    ['share-story', 'share-post'].forEach(function (id) { setText(id, C.shareButton); });
    ['save-story', 'save-post'].forEach(function (id) { setText(id, C.saveButton); });
    $('copy-link').setAttribute('aria-label', C.copyLinkButton);
    $('copy-link').title = C.copyLinkButton;
    setText('start-over', C.startOver);
    setText('get-note', C.getAppNote);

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
        // When the backup was saved, on this device's clock (the file's
        // timestamp is UTC, which can be a day off). A backup saved partway
        // through the recap's year only covers the year up to that day, so
        // the page and the cards say so.
        var saved = savedDay(current.exportedAt);
        var through = saved && saved.slice(0, 4) === String(year) ? saved : null;
        if (saved) {
            notes.push(fill(through ? C.exportedPartial : C.exportedOn,
                { date: dayLabel(saved, true) + ', ' + saved.slice(0, 4), year: year }));
        }
        yearButtons('years', year);
        renderRecap(stats, { demo: current.demo, notes: notes.join(' '), through: through });
    }

    // --- the recap -----------------------------------------------------------
    // [label, value, detail, wide, note] for each stat the numbers support
    function statRows(s) {
        var rows = [[C.statLifts, num(s.lifts), '', false]];
        if (s.sets) rows.push([C.statSets, num(s.sets), '', false]);
        if (s.weeks) rows.push([C.statWeeks, num(s.weeks.count), fill(C.statWeeksDetail, { count: num(s.weeks.streak) }), false]);
        if (s.day) rows.push([C.statDay, s.day.name, plural(s.day.lifts, 'lift'), false]);
        if (s.volume) rows.push([C.statVolume, num(s.volume), '', false, C.statVolumeNote]);
        if (s.prs) rows.push([C.statPrs, num(s.prs) + ' 🔥', '', false, C.statPrsNote]);
        if (s.movement) rows.push([C.statMovement, s.movement.name, fill(C.statMovementDetail, { count: plural(s.movement.lifts, 'lift') }), true]);
        if (s.improved) rows.push([C.statImproved, s.improved.name, s.improved.from + ' → ' + s.improved.to, true, C.statImprovedNote]);
        if (s.volumeMovement) rows.push([C.statVolumeMovement, s.volumeMovement.name, fill(C.statVolumeMovementDetail, { count: num(s.volumeMovement.volume) }), true]);
        if (s.month) rows.push([C.statMonth, s.month.name, fill(C.statMonthDetail, { count: plural(s.month.lifts, 'lift') }), false]);
        if (s.first) rows.push([C.statFirst, dayLabel(s.first.date, false), s.first.title || '', false]);
        if (s.heaviest) rows.push([C.statHeaviest, heaviestValue(s.heaviest), s.heaviest.movement || '', true, C.statHeaviestNote]);
        // small ones sit two to a line; one left without a partner goes wide
        var open = -1;
        rows = rows.map(function (r) { return r.slice(); });
        rows.forEach(function (r, i) {
            if (r[3]) { if (open >= 0) rows[open][3] = true; open = -1; }
            else open = open >= 0 ? -1 : i;
        });
        if (open >= 0) rows[open][3] = true;
        return rows;
    }

    function renderRecap(stats, opts) {
        shown = { stats: stats, demo: !!opts.demo, shared: !!opts.shared, through: opts.through || null };
        var tiles = $('tiles');
        tiles.textContent = '';
        statRows(stats).forEach(function (r) {
            // a pane: label, value, then its detail and any fine print
            var stat = document.createElement('div');
            stat.className = 'itb-stat' + (r[3] ? ' wide' : '');
            var label = document.createElement('p');
            label.className = 'itb-stat-label';
            label.textContent = r[0];
            var value = document.createElement('p');
            value.className = 'itb-stat-value';
            value.textContent = r[1];
            stat.appendChild(label);
            stat.appendChild(value);
            if (r[2]) {
                var detail = document.createElement('p');
                detail.className = 'itb-stat-detail';
                detail.textContent = r[2];
                stat.appendChild(detail);
            }
            if (r[4]) {
                var note = document.createElement('p');
                note.className = 'itb-fine itb-stat-note';
                note.textContent = r[4];
                stat.appendChild(note);
            }
            tiles.appendChild(stat);
        });
        setText('notes', opts.notes || '');
        $('notes').hidden = !opts.notes;
        if (opts.shared) { $('years').hidden = true; }
        $('share-area').hidden = !!opts.shared;
        setText('start-over', opts.shared ? C.makeYours : C.startOver);
        show('recap', { demo: opts.demo, shared: opts.shared, year: stats.year });
        if (!opts.shared) {
            drawCards(stats, opts.demo, shown.through);
        }
    }

    // the caption that goes along with a shared card
    function shareText(s, demo) {
        var parts = [plural(s.lifts, 'lift')];
        if (s.sets) parts.push(plural(s.sets, 'set'));
        if (s.movement) parts.push(fill(C.shareMovement, { name: s.movement.name }));
        if (s.month) parts.push(fill(C.shareMonth, { name: s.month.name }));
        if (s.heaviest) parts.push(fill(C.shareHeaviest, { set: heaviestValue(s.heaviest) + (s.heaviest.movement ? ' ' + s.heaviest.movement : '') }));
        var text = fill(C.shareText, { name: nameFor(s.year), year: s.year, list: parts.join(', ') });
        return (demo ? C.shareDemo : '') + text + '\n' + 'liftbookapp.com' + CFG.route;
    }

    function shareLink() {
        return location.origin + CFG.route + '#' + Y.encodeShare(shown.stats, shown.demo);
    }

    // --- share cards (drawn here, on a canvas) ---------------------------------
    // Drawn like the app's own share cards (liftbook: StoryCard.tsx,
    // storyLayout.ts): ruled paper, the title top left in Schoolbell, the
    // barbell and "liftbook" top right, hatched pencil bars, the domain
    // bottom right. Colors are the app's theme, light or dark with the
    // system, like the app's cards.
    var cards = {}; // story / post -> { blob, url }
    var CARD_W = 1080, CARD_LEFT = 90, BASE_PITCH = 72;
    var CAP_HEIGHT = 0.752;       // Schoolbell cap height, per em
    var LOGO_ASPECT = 805 / 384;  // barbell.png
    var FRAMES = {
        // the story keeps clear of Instagram's top and bottom overlays
        story: { height: 1920, titleBaseline: 268, titleSize: 120, capTop: 176, logoHeight: 78, wordmarkSize: 44, dateSize: 46, firstRule: 366, rowsEnd: 1652, maxPitch: 100, summarySize: 54, urlSize: 40 },
        post: { height: 1350, titleBaseline: 182, titleSize: 110, capTop: 98, logoHeight: 72, wordmarkSize: 40, dateSize: 44, firstRule: 274, rowsEnd: 1200, maxPitch: 96, summarySize: 50, urlSize: 38 }
    };
    var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    function cardColors() {
        return darkQuery && darkQuery.matches ? THEME.dark : THEME.light;
    }

    var barbell = new Image();
    var barbellReady = new Promise(function (resolve) {
        barbell.onload = resolve;
        barbell.onerror = resolve;
        barbell.src = '/assets/images/barbell.png';
    });

    function hand(ctx, size) { ctx.font = size + 'px ' + HAND; }

    // largest size from `size` down to `min` at which `text` fits `maxWidth`
    function fitHand(ctx, text, maxWidth, size, min) {
        for (; size > min; size -= 1) {
            hand(ctx, size);
            if (ctx.measureText(text).width <= maxWidth) return size;
        }
        hand(ctx, min);
        return min;
    }

    function clipText(ctx, text, maxWidth) {
        if (ctx.measureText(text).width <= maxWidth) return text;
        while (text.length > 1 && ctx.measureText(text + '…').width > maxWidth) text = text.slice(0, -1);
        return text + '…';
    }

    // the barbell is a black shape on transparent; recolor it to the ink
    function tinted(image, width, height, color) {
        var c = document.createElement('canvas');
        c.width = Math.ceil(width);
        c.height = Math.ceil(height);
        var x = c.getContext('2d');
        x.drawImage(image, 0, 0, c.width, c.height);
        x.globalCompositeOperation = 'source-in';
        x.fillStyle = color;
        x.fillRect(0, 0, c.width, c.height);
        return c;
    }

    // the app's pencil hatching (StoryCard.tsx): 45° strokes, tiled
    function hatch(ctx, color) {
        var c = document.createElement('canvas');
        c.width = c.height = 12;
        var x = c.getContext('2d');
        x.strokeStyle = color;
        x.lineWidth = 2.6;
        x.lineCap = 'square';
        x.beginPath();
        x.moveTo(0, 12); x.lineTo(12, 0);
        x.moveTo(-3, 3); x.lineTo(3, -3);
        x.moveTo(9, 15); x.lineTo(15, 9);
        x.stroke();
        return ctx.createPattern(c, 'repeat');
    }

    // Deterministic wobble, so a bar looks hand-drawn but is the same every
    // time (StoryCard.tsx jitter / pencilBarPath)
    function jitter(seed) {
        var x = Math.sin(seed * 12.9898) * 43758.5453;
        return (x - Math.floor(x)) * 2 - 1;
    }

    function pencilBar(ctx, x, bottom, width, height, seed, color, fill) {
        var stroke = 4, r = Math.min(10, width / 2, height / 2), top = bottom - height;
        function w(k) { return jitter(seed * 13 + k) * Math.max(1, stroke * 0.45); }
        var l = x + w(1), rt = x + width + w(2), yt = top + w(3), yb = bottom + w(4);
        ctx.beginPath();
        ctx.moveTo(l + r, yt);
        ctx.quadraticCurveTo((l + rt) / 2, yt + w(5), rt - r, yt + w(6) * 0.5);
        ctx.quadraticCurveTo(rt, yt, rt, yt + r);
        ctx.quadraticCurveTo(rt + w(7), (yt + yb) / 2, rt, yb - r);
        ctx.quadraticCurveTo(rt, yb, rt - r, yb);
        ctx.quadraticCurveTo((l + rt) / 2, yb + w(8), l + r, yb);
        ctx.quadraticCurveTo(l, yb, l, yb - r);
        ctx.quadraticCurveTo(l + w(9), (yt + yb) / 2, l, yt + r);
        ctx.quadraticCurveTo(l, yt, l + r, yt);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = stroke;
        ctx.lineJoin = 'round';
        ctx.stroke();
    }

    // one-line stats under the bars, the first that the numbers support
    function cardLines(s) {
        var out = [];
        if (s.movement) out.push([C.statMovement, s.movement.name]);
        if (s.improved) out.push([C.statImproved, s.improved.name + ' ' + s.improved.from + ' → ' + s.improved.to]);
        if (s.heaviest) out.push([C.cardHeaviest, (s.heaviest.movement ? s.heaviest.movement + ' ' : '') + heaviestValue(s.heaviest)]);
        if (s.weeks) out.push([C.statWeeks, fill(C.cardWeeks, { count: num(s.weeks.count), streak: num(s.weeks.streak) })]);
        if (s.day) out.push([C.statDay, s.day.name]);
        if (s.first) out.push([C.statFirst, dayLabel(s.first.date, false)]);
        return out.slice(0, 3);
    }

    // The year in bars: the lift count written big, a pencil bar for each
    // month, then a few one-line stats. Everything sits on a twelve-rule
    // page under the header, so story and post are the same drawing at two
    // rule pitches.
    function drawCard(kind, s, demo, through) {
        var f = FRAMES[kind], col = cardColors();
        var W = CARD_W, H = f.height, right = W - CARD_LEFT, inner = right - CARD_LEFT;
        var canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        var ctx = canvas.getContext('2d');
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = col.paper;
        ctx.fillRect(0, 0, W, H);

        // brand lockup, top right: its top is level with the title's cap top
        var logoW = f.logoHeight * LOGO_ASPECT, logoX = right - logoW;
        if (barbell.naturalWidth) ctx.drawImage(tinted(barbell, logoW, f.logoHeight, col.ink), logoX, f.capTop, logoW, f.logoHeight);
        ctx.fillStyle = col.ink;
        ctx.textAlign = 'center';
        hand(ctx, f.wordmarkSize);
        ctx.fillText('liftbook', logoX + logoW / 2, f.capTop + f.logoHeight + f.wordmarkSize * 0.95);

        // title, top left: one line if it fits beside the lockup, else the
        // year on its own line above the rest
        var name = nameFor(s.year), yearStr = String(s.year);
        var titleW = logoX - 80 - CARD_LEFT;
        var lines = [name];
        var size = fitHand(ctx, name, titleW, f.titleSize, f.titleSize * 0.75);
        var baseline = f.titleBaseline;
        if (ctx.measureText(name).width > titleW) {
            var rest = name.indexOf(yearStr) === 0 ? name.slice(yearStr.length).replace(/^\s+/, '') : '';
            lines = rest ? [yearStr, rest] : [name];
            var widest = lines.reduce(function (a, b) { hand(ctx, 100); return ctx.measureText(a).width > ctx.measureText(b).width ? a : b; });
            size = fitHand(ctx, widest, titleW, f.titleSize, f.titleSize * 0.4);
            baseline = f.capTop + CAP_HEIGHT * size + (lines.length - 1) * 1.05 * size;
        }
        ctx.textAlign = 'left';
        hand(ctx, size);
        lines.forEach(function (line, i) {
            ctx.fillText(clipText(ctx, line, titleW), CARD_LEFT, baseline - (lines.length - 1 - i) * 1.05 * size);
        });

        var firstRule = f.firstRule + Math.max(0, baseline - f.titleBaseline);
        var pitch = Math.min(f.maxPitch, (f.rowsEnd + 68 - firstRule) / 12);
        var k = pitch / 100;
        function rule(n) { return firstRule + n * pitch; }
        function write(text, x, y, px, color, align) {
            hand(ctx, px);
            ctx.fillStyle = color;
            ctx.textAlign = align || 'left';
            ctx.fillText(text, x, y);
        }

        ctx.fillStyle = col.rule;
        for (var y = firstRule; y < H; y += pitch) ctx.fillRect(0, Math.round(y) - 1, W, 2);

        // on the first rule, where the app writes the date
        var tag = demo ? C.cardDemo : through ? fill(C.cardThrough, { date: dayLabel(through, false) }) : '';
        if (tag) write(tag, CARD_LEFT, firstRule, f.dateSize, col.secondary);

        // the count, written big
        var count = num(s.lifts);
        write(count, CARD_LEFT, rule(2), 190 * k, col.ink);
        var countW = ctx.measureText(count).width;
        write(s.lifts === 1 ? 'lift' : 'lifts', CARD_LEFT + countW + 24 * k, rule(2), 72 * k, col.ink);
        // sets, and the year's volume under them, beside the count
        var liftsW = ctx.measureText(s.lifts === 1 ? 'lift' : 'lifts').width;
        var sideRoom = inner - countW - 24 * k - liftsW - 44 * k;
        var side = [];
        if (s.sets) side.push(plural(s.sets, 'set'));
        if (s.volume) side.push(fill(C.cardVolume, { count: num(s.volume) }));
        side.forEach(function (text, i) {
            fitHand(ctx, text, sideRoom, 48 * k, 30 * k);
            ctx.fillStyle = col.secondary;
            ctx.textAlign = 'right';
            ctx.fillText(text, right, rule(2 - (side.length - 1 - i)));
        });

        // a bar a month, standing on a rule; the busiest has its count over it
        var months = s.months || [];
        var most = Math.max.apply(null, months.concat([1]));
        var barW = 50, gap = (inner - 12 * barW) / 11, base = rule(7), tall = 3.3 * pitch;
        var pattern = hatch(ctx, col.ink);
        for (var m = 0; m < 12; m++) {
            var bx = CARD_LEFT + m * (barW + gap);
            var n = months[m] || 0;
            var bh = n ? Math.max(24 * k, tall * n / most) : 0;
            if (n) pencilBar(ctx, bx, base, barW, bh, m + 1, col.ink, pattern);
            write(Y.MONTHS[m].charAt(0), bx + barW / 2, base + 62 * k, 44 * k, col.secondary, 'center');
            if (s.month && s.month.index === m) {
                write(num(s.month.lifts), bx + barW / 2, base - bh - 20 * k, 44 * k, col.ink, 'center');
            }
        }

        cardLines(s).forEach(function (line, i) {
            write(line[0], CARD_LEFT, rule(9 + i), 42 * k, col.secondary);
            var room = inner - ctx.measureText(line[0]).width - 44 * k;
            fitHand(ctx, line[1], room, 54 * k, 38 * k);
            ctx.fillStyle = col.ink;
            ctx.textAlign = 'right';
            ctx.fillText(clipText(ctx, line[1], room), right, rule(9 + i));
        });

        // footer, on the last rule: PRs (as the app marks them) and the domain
        write(C.cardFooter, right, rule(12), f.urlSize, col.secondary, 'right');
        if (s.prs) write(fill(C.cardPrs, { count: plural(s.prs, 'PR') }), CARD_LEFT, rule(12), f.summarySize, col.ink);
        ctx.textAlign = 'left';
        return canvas;
    }

    function drawCards(s, demo, through) {
        $('img-story').alt = nameFor(s.year) + ' story card';
        $('img-post').alt = nameFor(s.year) + ' post card';
        var fontReady = document.fonts && document.fonts.load ? document.fonts.load('50px Schoolbell').catch(function () {}) : Promise.resolve();
        Promise.all([fontReady, barbellReady]).then(function () {
            ['story', 'post'].forEach(function (kind) {
                drawCard(kind, s, demo, through).toBlob(function (blob) {
                    if (!blob) return;
                    if (cards[kind]) URL.revokeObjectURL(cards[kind].url);
                    cards[kind] = { blob: blob, url: URL.createObjectURL(blob) };
                    $('img-' + kind).src = cards[kind].url;
                }, 'image/png');
            });
        });
    }

    // the cards follow light/dark, so redraw them when it flips
    if (darkQuery && darkQuery.addEventListener) {
        darkQuery.addEventListener('change', function () {
            if (shown && !shown.shared) drawCards(shown.stats, shown.demo, shown.through);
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
            navigator.share({ files: [file], text: shareText(shown.stats, shown.demo) }).catch(function (e) {
                if (!e || e.name !== 'AbortError') save(kind);
            });
        } else {
            save(kind);
        }
    }

    // copies, then says so (and what the link carries) beside the icon for a moment
    var copyTimer;
    function copy(text) {
        function done() {
            setText('copy-status', C.copied);
            clearTimeout(copyTimer);
            copyTimer = setTimeout(function () { setText('copy-status', ''); }, 6000);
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
    $('copy-link').addEventListener('click', function () { copy(shareLink()); });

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
