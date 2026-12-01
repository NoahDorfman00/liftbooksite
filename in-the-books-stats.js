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
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
        'August', 'September', 'October', 'November', 'December'];
    var DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
    // most improved: a movement needs this many lifts with a readable weight,
    // and its starting point is the best of the first few
    var IMPROVED_MIN_LIFTS = 5;
    var IMPROVED_BASELINE_LIFTS = 3;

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
    function moveKey(name) { return trim(name).replace(/\s+/g, ' ').toLowerCase(); }
    function cleanWeight(raw) {
        var w = trim(raw);
        if (!CLEAN_WEIGHT.test(w)) return null;
        var value = Number(w);
        return value > 0 && isFinite(value) ? { value: value, text: w } : null;
    }
    // the app's own reading of a weight (shareCard.ts parseWeight), used only
    // where the page counts what the app marks: PRs
    function appWeight(raw) {
        var value = parseFloat(raw);
        return isFinite(value) && value > 0 ? value : null;
    }
    // days since 1970-01-01 for a yyyy-mm-dd, or null when it isn't a real day
    function dayNumber(day) {
        var m = DATE_RE.exec(day);
        var ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        var d = new Date(ms);
        if (d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
        return Math.round(ms / 86400000);
    }

    // PRs in `year`, by the app's rule (shareCard.ts isPr): a movement's top
    // weight in a lift beats its top weight across every strictly older lift,
    // any year. A movement with no history can't PR. Counted once per
    // movement per lift.
    function countPrs(lifts, year) {
        var byDay = Object.create(null);
        lifts.forEach(function (lift) {
            if (!DATE_RE.test(lift.date)) return;
            var day = lift.date.slice(0, 10);
            (byDay[day] || (byDay[day] = [])).push(lift);
        });
        var best = Object.create(null); // movement -> top weight before today
        var prefix = String(year) + '-';
        var count = 0;
        Object.keys(byDay).sort().forEach(function (day) {
            var today = Object.create(null);
            byDay[day].forEach(function (lift) {
                var tops = Object.create(null);
                lift.movements.forEach(function (mv) {
                    var key = mv.name.trim().toLowerCase();
                    mv.sets.forEach(function (set) {
                        var w = appWeight(set.weight);
                        if (w !== null && !(tops[key] >= w)) tops[key] = w;
                    });
                });
                Object.keys(tops).forEach(function (key) {
                    if (day.indexOf(prefix) === 0 && best[key] !== undefined && tops[key] > best[key]) count++;
                    if (!(today[key] >= tops[key])) today[key] = tops[key];
                });
            });
            Object.keys(today).forEach(function (key) {
                if (!(best[key] >= today[key])) best[key] = today[key];
            });
        });
        return count;
    }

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
            heaviest: null,
            months: null,   // lifts in each month, january first
            weeks: null,    // { count, streak }: weeks with a lift, longest run of them
            day: null,      // { index, name, lifts }: the weekday lifted on most
            improved: null, // { name, from, to, lifts }
            volume: null,   // weight × reps, summed over sets where both are plain numbers
            volumeMovement: null, // { name, volume }: the movement with the most of it
            prs: null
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
        var volume = 0;

        inYear.forEach(function (entry) {
            var liftSets = 0;
            var seenHere = Object.create(null);
            entry.lift.movements.forEach(function (mv) {
                var logged = mv.sets.filter(isLoggedSet);
                liftSets += logged.length;
                var name = trim(mv.name).replace(/\s+/g, ' ');
                if (name) {
                    var key = name.toLowerCase();
                    var rec = moves[key] || (moves[key] = { names: Object.create(null), lifts: 0, sets: 0, order: moveOrder++, tops: [], volume: 0 });
                    rec.names[name] = (rec.names[name] || 0) + 1;
                    rec.sets += logged.length;
                    if (!seenHere[key]) { seenHere[key] = true; rec.lifts++; rec.tops.push(null); }
                }
                logged.forEach(function (set) {
                    var clean = cleanWeight(set.weight);
                    if (!clean) return;
                    var weight = clean.value, w = clean.text;
                    // this lift's top weight for the movement
                    if (name) {
                        var tops = moves[name.toLowerCase()].tops;
                        if (!tops[tops.length - 1] || weight > tops[tops.length - 1].value) tops[tops.length - 1] = clean;
                    }
                    var r = trim(set.reps);
                    var reps = CLEAN_REPS.test(r) ? Number(r) : null;
                    if (reps) {
                        volume += weight * reps;
                        if (name) moves[name.toLowerCase()].volume += weight * reps;
                    }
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
        // the spelling used most often
        function displayName(rec) {
            var display = null;
            Object.keys(rec.names).forEach(function (n) {
                if (display === null || rec.names[n] > rec.names[display]) display = n;
            });
            return display;
        }
        if (best) result.movement = { name: displayName(best), lifts: best.lifts, sets: best.sets };

        // most improved: among movements with enough lifts that have a
        // readable weight, the biggest rise (in percent) from the best top
        // weight of the first few lifts to the best one after them. Both
        // numbers are as written; nothing is estimated.
        var improved = null;
        Object.keys(moves).forEach(function (key) {
            var tops = moves[key].tops.filter(function (top) { return top !== null; });
            if (tops.length < IMPROVED_MIN_LIFTS) return;
            var from = null, to = null;
            tops.forEach(function (top, i) {
                if (i < IMPROVED_BASELINE_LIFTS) { if (!from || top.value > from.value) from = top; }
                else if (!to || top.value > to.value) to = top;
            });
            var gain = (to.value - from.value) / from.value;
            if (gain > 0 && (!improved || gain > improved.gain ||
                (gain === improved.gain && moves[key].order < improved.rec.order))) {
                improved = { gain: gain, rec: moves[key], from: from.text, to: to.text, lifts: tops.length };
            }
        });
        if (improved) result.improved = { name: displayName(improved.rec), from: improved.from, to: improved.to, lifts: improved.lifts };

        // volume, as the app counts it: no unit, because the app doesn't impose one
        if (volume > 0) {
            result.volume = Math.round(volume);
            var heavy = null;
            Object.keys(moves).forEach(function (key) {
                if (moves[key].volume > 0 && (!heavy || moves[key].volume > heavy.volume ||
                    (moves[key].volume === heavy.volume && moves[key].order < heavy.order))) heavy = moves[key];
            });
            if (heavy) result.volumeMovement = { name: displayName(heavy), volume: Math.round(heavy.volume) };
        }

        result.months = months.map(function (mo) { return mo.lifts; });

        // weeks (monday to sunday) with a lift, and the longest run of them;
        // the weekday lifted on most (ties go to the earlier day, monday first)
        var weekSeen = Object.create(null);
        var dayCounts = [0, 0, 0, 0, 0, 0, 0];
        var seenDay = Object.create(null);
        inYear.forEach(function (entry) {
            var n = dayNumber(entry.day);
            if (n === null) return;
            weekSeen[Math.floor((n + 3) / 7)] = true;
            if (!seenDay[entry.day]) { seenDay[entry.day] = true; dayCounts[(((n + 4) % 7) + 7) % 7]++; }
        });
        var weekList = Object.keys(weekSeen).map(Number).sort(function (a, b) { return a - b; });
        var streak = 0, run = 0;
        weekList.forEach(function (w, i) {
            run = i > 0 && w === weekList[i - 1] + 1 ? run + 1 : 1;
            if (run > streak) streak = run;
        });
        if (weekList.length >= 2) result.weeks = { count: weekList.length, streak: streak };
        var topDay = -1;
        [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
            if (topDay < 0 || dayCounts[d] > dayCounts[topDay]) topDay = d;
        });
        if (dayCounts[topDay] >= 2) result.day = { index: topDay, name: DAYS[topDay], lifts: dayCounts[topDay] };

        var prs = countPrs(lifts, year);
        result.prs = prs > 0 ? prs : null;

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

    // --- share link: only the computed stats, in the URL fragment --------------
    // That is the numbers plus the names they mention: movement names and the
    // first lift's title, each capped at MAX_TEXT. Never the lifts themselves.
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
        if (stats.weeks) p.w = [stats.weeks.count, stats.weeks.streak];
        if (stats.day) p.a = [stats.day.index, stats.day.lifts];
        if (stats.improved) p.i = [clip(stats.improved.name), stats.improved.from, stats.improved.to];
        if (stats.prs) p.p = stats.prs;
        if (stats.volume) p.v = stats.volume;
        if (stats.volumeMovement) p.t = [clip(stats.volumeMovement.name), stats.volumeMovement.volume];
        if (demo) p.d = 1;
        return 'r1=' + toBase64Url(JSON.stringify(p));
    }

    function posInt(v) { return typeof v === 'number' && v >= 0 && v % 1 === 0 && v < 1e7; }
    function bigInt(v) { return typeof v === 'number' && v >= 1 && v % 1 === 0 && v < 1e11; } // a year's volume
    function str(v) { return typeof v === 'string' && v.length <= MAX_TEXT; }

    // Back to a stats object (only the fields a share carries), or null
    function decodeShare(fragment, nowYear) {
        var m = /^r1=([A-Za-z0-9_-]+)$/.exec(fragment);
        if (!m) return null;
        var p;
        try { p = JSON.parse(fromBase64Url(m[1])); } catch (e) { return null; }
        if (!isRecord(p) || !posInt(p.y) || p.y < 2020 || p.y > nowYear || !posInt(p.n) || p.n < 1) return null;
        var year = p.y;
        var s = { year: year, lifts: p.n, sets: null, movement: null, month: null, first: null, heaviest: null,
            months: null, weeks: null, day: null, improved: null, prs: null, volume: null, volumeMovement: null, demo: p.d === 1, shared: true };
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
        if (p.w !== undefined) {
            if (!Array.isArray(p.w) || !posInt(p.w[0]) || p.w[0] < 2 || p.w[0] > 54 || !posInt(p.w[1]) || p.w[1] < 1 || p.w[1] > p.w[0]) return null;
            s.weeks = { count: p.w[0], streak: p.w[1] };
        }
        if (p.a !== undefined) {
            if (!Array.isArray(p.a) || !posInt(p.a[0]) || p.a[0] > 6 || !posInt(p.a[1]) || p.a[1] < 2) return null;
            s.day = { index: p.a[0], name: DAYS[p.a[0]], lifts: p.a[1] };
        }
        if (p.i !== undefined) {
            if (!Array.isArray(p.i) || !str(p.i[0]) || !p.i[0] || [p.i[1], p.i[2]].some(function (w) {
                return typeof w !== 'string' || !CLEAN_WEIGHT.test(w) || w.length > 12;
            }) || !(Number(p.i[2]) > Number(p.i[1]))) return null;
            s.improved = { name: p.i[0], from: p.i[1], to: p.i[2] };
        }
        if (p.p !== undefined) { if (!posInt(p.p) || p.p < 1) return null; s.prs = p.p; }
        if (p.v !== undefined) { if (!bigInt(p.v)) return null; s.volume = p.v; }
        if (p.t !== undefined) {
            if (!Array.isArray(p.t) || !str(p.t[0]) || !p.t[0] || !bigInt(p.t[1]) || (s.volume !== null && p.t[1] > s.volume)) return null;
            s.volumeMovement = { name: p.t[0], volume: p.t[1] };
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
            { title: 'Push', moves: [['Bench Press', 135, 5], ['Overhead Press', 85, 8], ['Dips', 0, 10]] },
            { title: 'Pull', moves: [['Deadlift', 225, 5], ['Barbell Row', 115, 8], ['Pull Ups', 0, 8]] },
            { title: 'Legs', moves: [['Squat', 185, 5], ['Romanian Deadlift', 135, 8], ['Lunges', 40, 10]] },
            { title: 'Upper', moves: [['Bench Press', 125, 8], ['Incline Press', 50, 10], ['Lat Pulldown', 100, 10]] }
        ];
        var perMonth = [9, 8, 13, 11, 10, 7, 6, 9, 12, 11, 10, 0];
        var lifts = [];
        var n = 0;
        perMonth.forEach(function (count, month) {
            for (var i = 0; i < count; i++) {
                var day = Math.min(28, 1 + Math.floor((i * 28) / Math.max(count, 1)) + Math.floor(rand() * 2));
                var plan = days[n % 4];
                var progress = 1 + 0.2 * (n / 106); // every movement creeps up about a fifth over the year
                lifts.push({
                    id: 'demo-' + n,
                    date: year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'),
                    title: plan.title,
                    movements: plan.moves.map(function (mv) {
                        var sets = [];
                        var setCount = 3 + Math.floor(rand() * 2);
                        for (var k = 0; k < setCount; k++) {
                            var w = mv[1] ? String(Math.round((mv[1] * progress) / 5) * 5) : 'bw';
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
