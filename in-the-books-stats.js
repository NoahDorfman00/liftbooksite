// Year-in-review: reading a Liftbook backup and the numbers drawn from it.
// No DOM here, so scripts/check-in-the-books.mjs can run it in Node too.
//
// parseBackup mirrors the app's backup.ts (BACKUP_VERSION 1) exactly: the
// same checks, the same cleaning, the same refusals. Nothing in this file
// fetches or sends anything — the backup stays in the browser.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.LiftbookYear = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var BACKUP_VERSION = 1;
    var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;
    // a weight we can compare: digits, maybe a decimal part, nothing else.
    // "bw", "45+bw", "100kg", "1,000" are left out rather than guessed at.
    var CLEAN_WEIGHT = /^\d+(?:\.\d+)?$/;
    var CLEAN_REPS = /^\d+$/;
    var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july',
        'august', 'september', 'october', 'november', 'december'];

    function BackupError(reason) {
        this.name = 'BackupError';
        this.reason = reason; // 'unreadable' | 'newer'
        this.message = 'backup ' + reason;
    }
    BackupError.prototype = Object.create(Error.prototype);
    BackupError.prototype.constructor = BackupError;

    // --- same as backup.ts ---------------------------------------------------
    function isRecord(value) {
        return !!value && typeof value === 'object' && !Array.isArray(value);
    }

    function asString(value) {
        return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
    }

    function cleanSet(raw) {
        return isRecord(raw) ? { weight: asString(raw.weight), reps: asString(raw.reps) } : null;
    }

    function cleanMovement(raw) {
        if (!isRecord(raw)) return null;
        var sets = Array.isArray(raw.sets) ? raw.sets : [];
        return {
            name: asString(raw.name),
            sets: sets.map(cleanSet).filter(function (s) { return s !== null; })
        };
    }

    function cleanLift(raw) {
        if (!isRecord(raw)) return null;
        var id = asString(raw.id);
        if (!id) return null;
        var movements = Array.isArray(raw.movements) ? raw.movements : [];
        return {
            id: id,
            date: asString(raw.date),
            title: asString(raw.title),
            movements: movements.map(cleanMovement).filter(function (m) { return m !== null; })
        };
    }

    // { lifts, exportedAt } or throws BackupError ('newer' / 'unreadable')
    function parseBackup(text) {
        var parsed;
        try {
            parsed = JSON.parse(text);
        } catch (e) {
            throw new BackupError('unreadable');
        }
        if (!isRecord(parsed) || parsed.liftbook !== 'backup' || !Array.isArray(parsed.lifts)) {
            throw new BackupError('unreadable');
        }
        if (typeof parsed.version !== 'number') throw new BackupError('unreadable');
        if (parsed.version > BACKUP_VERSION) throw new BackupError('newer');
        // the same id twice in one file: first one wins
        var seen = Object.create(null);
        var lifts = parsed.lifts.map(cleanLift).filter(function (lift) {
            if (!lift || seen[lift.id]) return false;
            seen[lift.id] = true;
            return true;
        });
        return {
            lifts: lifts,
            exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null
        };
    }

    // --- the year's numbers --------------------------------------------------
    function trim(s) { return s.replace(/^\s+|\s+$/g, ''); }
    function isLoggedSet(set) { return trim(set.weight) !== '' || trim(set.reps) !== ''; }

    // Every stat is null when the file can't support it; the page hides those.
    function computeStats(lifts, year) {
        var prefix = String(year) + '-';
        var inYear = [];
        var noDate = 0;
        var dated = [];
        lifts.forEach(function (lift, index) {
            var m = DATE_RE.exec(lift.date);
            if (!m) { noDate++; return; }
            dated.push(lift.date.slice(0, 10));
            if (lift.date.indexOf(prefix) === 0) inYear.push({ lift: lift, index: index, day: lift.date.slice(0, 10), month: Number(m[2]) - 1 });
        });
        dated.sort();

        var result = {
            year: year,
            totalInFile: lifts.length,
            fileFirst: dated.length ? dated[0] : null,
            fileLast: dated.length ? dated[dated.length - 1] : null,
            noDate: noDate,
            lifts: inYear.length,
            sets: null,
            movement: null,
            month: null,
            first: null,
            heaviest: null
        };
        if (!inYear.length) return result;

        // in date order; same day keeps the file's order
        inYear.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.index - b.index; });

        var totalSets = 0;
        var moves = Object.create(null); // key -> { names, lifts, sets, order }
        var moveOrder = 0;
        var months = [];
        for (var i = 0; i < 12; i++) months.push({ lifts: 0, sets: 0 });
        var heaviest = null;

        inYear.forEach(function (entry) {
            var liftSets = 0;
            var seenHere = Object.create(null);
            entry.lift.movements.forEach(function (mv) {
                var logged = mv.sets.filter(isLoggedSet);
                liftSets += logged.length;
                var name = trim(mv.name).replace(/\s+/g, ' ');
                if (name) {
                    var key = name.toLowerCase();
                    var rec = moves[key] || (moves[key] = { names: Object.create(null), lifts: 0, sets: 0, order: moveOrder++ });
                    rec.names[name] = (rec.names[name] || 0) + 1;
                    rec.sets += logged.length;
                    if (!seenHere[key]) { seenHere[key] = true; rec.lifts++; }
                }
                logged.forEach(function (set) {
                    var w = trim(set.weight);
                    if (!CLEAN_WEIGHT.test(w)) return;
                    var weight = Number(w);
                    if (!(weight > 0) || !isFinite(weight)) return;
                    var r = trim(set.reps);
                    var reps = CLEAN_REPS.test(r) ? Number(r) : null;
                    if (!heaviest || weight > heaviest.value ||
                        (weight === heaviest.value && (reps || 0) > (heaviest.reps || 0))) {
                        heaviest = { value: weight, weight: w, reps: reps, movement: name || null, day: entry.day };
                    }
                });
            });
            totalSets += liftSets;
            months[entry.month].lifts++;
            months[entry.month].sets += liftSets;
        });

        result.sets = totalSets > 0 ? totalSets : null;

        // most logged = in the most lifts; ties go to more sets, then whichever came first
        var best = null;
        Object.keys(moves).forEach(function (key) {
            var rec = moves[key];
            if (!best || rec.lifts > best.lifts || (rec.lifts === best.lifts &&
                (rec.sets > best.sets || (rec.sets === best.sets && rec.order < best.order)))) best = rec;
        });
        if (best) {
            // the spelling used most often
            var display = null;
            Object.keys(best.names).forEach(function (n) {
                if (display === null || best.names[n] > best.names[display]) display = n;
            });
            result.movement = { name: display, lifts: best.lifts, sets: best.sets };
        }

        // busiest month needs a month with 2+ lifts; ties go to more sets, then earlier
        var top = -1;
        months.forEach(function (mo, idx) {
            if (top < 0 || mo.lifts > months[top].lifts || (mo.lifts === months[top].lifts && mo.sets > months[top].sets)) top = idx;
        });
        if (top >= 0 && months[top].lifts >= 2) {
            result.month = { index: top, name: MONTHS[top], lifts: months[top].lifts };
        }

        var first = inYear[0];
        result.first = { date: first.day, title: trim(first.lift.title) || null };
        result.heaviest = heaviest ? { weight: heaviest.weight, reps: heaviest.reps, movement: heaviest.movement, date: heaviest.day } : null;
        return result;
    }

    // The recap's year: the latest year the lifts are dated in, never past
    // `nowYear` (a typo'd future date shouldn't win); nowYear when none are.
    // Also every year present, newest first, for switching between them.
    function yearsInFile(lifts, nowYear) {
        var seen = Object.create(null);
        lifts.forEach(function (lift) {
            var m = DATE_RE.exec(lift.date);
            if (m && Number(m[1]) <= nowYear) seen[m[1]] = true;
        });
        var years = Object.keys(seen).map(Number).sort(function (a, b) { return b - a; });
        return { pick: years.length ? years[0] : nowYear, years: years };
    }

    // --- share link: only the computed numbers, in the URL fragment -----------
    var MAX_TEXT = 60;
    function clip(s) { s = String(s); return s.length > MAX_TEXT ? s.slice(0, MAX_TEXT - 1) + '…' : s; }

    function toBase64Url(str) {
        var bytes = new TextEncoder().encode(str);
        var bin = '';
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function fromBase64Url(input) {
        if (!/^[A-Za-z0-9_-]+$/.test(input)) throw new Error('bad alphabet');
        var b64 = input.replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }

    function encodeShare(stats, demo) {
        var p = { y: stats.year, n: stats.lifts };
        if (stats.sets) p.s = stats.sets;
        if (stats.movement) p.m = [clip(stats.movement.name), stats.movement.lifts];
        if (stats.month) p.b = [stats.month.index, stats.month.lifts];
        if (stats.first) p.f = stats.first.title ? [stats.first.date, clip(stats.first.title)] : [stats.first.date];
        if (stats.heaviest) {
            p.h = [stats.heaviest.weight, stats.heaviest.reps === null ? 0 : stats.heaviest.reps, stats.heaviest.movement ? clip(stats.heaviest.movement) : ''];
        }
        if (demo) p.d = 1;
        return 'r1=' + toBase64Url(JSON.stringify(p));
    }

    function posInt(v) { return typeof v === 'number' && v >= 0 && v % 1 === 0 && v < 1e7; }
    function str(v) { return typeof v === 'string' && v.length <= MAX_TEXT; }

    // Back to a stats object (only the fields a share carries), or null
    function decodeShare(fragment, nowYear) {
        var m = /^r1=([A-Za-z0-9_-]+)$/.exec(fragment);
        if (!m) return null;
        var p;
        try { p = JSON.parse(fromBase64Url(m[1])); } catch (e) { return null; }
        if (!isRecord(p) || !posInt(p.y) || p.y < 2020 || p.y > nowYear || !posInt(p.n) || p.n < 1) return null;
        var year = p.y;
        var s = { year: year, lifts: p.n, sets: null, movement: null, month: null, first: null, heaviest: null, demo: p.d === 1, shared: true };
        if (p.s !== undefined) { if (!posInt(p.s) || p.s < 1) return null; s.sets = p.s; }
        if (p.m !== undefined) {
            if (!Array.isArray(p.m) || !str(p.m[0]) || !p.m[0] || !posInt(p.m[1]) || p.m[1] < 1) return null;
            s.movement = { name: p.m[0], lifts: p.m[1] };
        }
        if (p.b !== undefined) {
            if (!Array.isArray(p.b) || !posInt(p.b[0]) || p.b[0] > 11 || !posInt(p.b[1]) || p.b[1] < 2) return null;
            s.month = { index: p.b[0], name: MONTHS[p.b[0]], lifts: p.b[1] };
        }
        if (p.f !== undefined) {
            if (!Array.isArray(p.f) || typeof p.f[0] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.f[0]) ||
                p.f[0].indexOf(year + '-') !== 0 || (p.f[1] !== undefined && !str(p.f[1]))) return null;
            s.first = { date: p.f[0], title: p.f[1] || null };
        }
        if (p.h !== undefined) {
            if (!Array.isArray(p.h) || typeof p.h[0] !== 'string' || !CLEAN_WEIGHT.test(p.h[0]) || p.h[0].length > 12 ||
                !posInt(p.h[1]) || !str(p.h[2])) return null;
            s.heaviest = { weight: p.h[0], reps: p.h[1] || null, movement: p.h[2] || null };
        }
        return s;
    }

    // --- demo: made-up lifts, clearly marked as such --------------------------
    // Deterministic, so the demo looks the same every time. Never mistaken
    // for a real file: it's built here, has a demo flag and every lift id
    // starts with "demo-".
    function demoBackup(year) {
        var seed = 7;
        function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
        var days = [
            { title: 'push', moves: [['bench press', 135, 5], ['overhead press', 85, 8], ['dips', 0, 10]] },
            { title: 'pull', moves: [['deadlift', 225, 5], ['barbell row', 115, 8], ['pull ups', 0, 8]] },
            { title: 'legs', moves: [['squat', 185, 5], ['romanian deadlift', 135, 8], ['lunges', 40, 10]] },
            { title: 'upper', moves: [['bench press', 125, 8], ['incline press', 50, 10], ['lat pulldown', 100, 10]] }
        ];
        var perMonth = [9, 8, 13, 11, 10, 7, 6, 9, 12, 11, 10, 0];
        var lifts = [];
        var n = 0;
        perMonth.forEach(function (count, month) {
            for (var i = 0; i < count; i++) {
                var day = Math.min(28, 1 + Math.floor((i * 28) / Math.max(count, 1)) + Math.floor(rand() * 2));
                var plan = days[n % 4];
                var progress = Math.floor(n / 4) * 2.5;
                lifts.push({
                    id: 'demo-' + n,
                    date: year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'),
                    title: plan.title,
                    movements: plan.moves.map(function (mv) {
                        var sets = [];
                        var setCount = 3 + Math.floor(rand() * 2);
                        for (var k = 0; k < setCount; k++) {
                            var w = mv[1] ? String(Math.round((mv[1] + progress) / 5) * 5) : 'bw';
                            sets.push({ weight: w, reps: String(mv[2]) });
                        }
                        return { name: mv[0], sets: sets };
                    })
                });
                n++;
            }
        });
        return { liftbook: 'backup', version: 1, exportedAt: year + '-11-30T12:00:00.000Z', demo: true, lifts: lifts };
    }

    return {
        BACKUP_VERSION: BACKUP_VERSION,
        MONTHS: MONTHS,
        BackupError: BackupError,
        parseBackup: parseBackup,
        computeStats: computeStats,
        yearsInFile: yearsInFile,
        encodeShare: encodeShare,
        decodeShare: decodeShare,
        demoBackup: demoBackup
    };
});
