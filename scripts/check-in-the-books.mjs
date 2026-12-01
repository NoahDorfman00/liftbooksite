// Checks for the "in the books" page's backup reader and stats.
// Run: node scripts/check-in-the-books.mjs
// Every lift here is made up for the test; no real history is committed.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const Y = require('../in-the-books-stats.js');

let passed = 0;
const check = (name, fn) => {
    try { fn(); passed++; console.log('ok   ' + name); }
    catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
};
const backup = (lifts, extra = {}) => JSON.stringify({ liftbook: 'backup', version: 1, exportedAt: '2026-11-30T12:00:00.000Z', lifts, ...extra });
const refuses = (text, reason) => assert.throws(() => Y.parseBackup(text), (e) => e.reason === reason);
const lift = (id, date, movements, title = 'test') => ({ id, date, title, movements });
const mv = (name, ...sets) => ({ name, sets: sets.map(([weight, reps]) => ({ weight, reps })) });

check('valid v1 backup parses and counts', () => {
    const { lifts } = Y.parseBackup(backup([
        lift('a', '2026-01-03', [mv('Bench Press', ['135', '5'], ['135', '5']), mv('row', ['95', '8'])], 'push'),
        lift('b', '2026-01-10', [mv('bench press', ['140', '5'])]),
        lift('c', '2026-02-02', [mv('squat', ['185', '5'], ['', ''])]),
    ]));
    const s = Y.computeStats(lifts, 2026);
    assert.equal(s.lifts, 3);
    assert.equal(s.sets, 5); // the blank set isn't counted
    assert.equal(s.movement.lifts, 2);
    assert.equal(s.movement.name.toLowerCase(), 'bench press');
    assert.deepEqual([s.month.name, s.month.lifts], ['january', 2]);
    assert.deepEqual(s.first, { date: '2026-01-03', title: 'push' });
    assert.deepEqual([s.heaviest.weight, s.heaviest.reps, s.heaviest.movement], ['185', 5, 'squat']);
});

check('version 2 is refused as newer', () => refuses(backup([], { version: 2 }), 'newer'));
check('version 1.5 is refused as newer', () => refuses(backup([], { version: 1.5 }), 'newer'));
check('version 0 with a valid shape still reads (like the app)', () => assert.equal(Y.parseBackup(backup([], { version: 0 })).lifts.length, 0));
check('garbage JSON is unreadable', () => refuses('{not json', 'unreadable'));
check('empty file is unreadable', () => refuses('', 'unreadable'));
check('missing liftbook key is unreadable', () => refuses(JSON.stringify({ version: 1, lifts: [] }), 'unreadable'));
check('wrong liftbook value is unreadable', () => refuses(JSON.stringify({ liftbook: 'other', version: 1, lifts: [] }), 'unreadable'));
check('lifts not an array is unreadable', () => refuses(JSON.stringify({ liftbook: 'backup', version: 1, lifts: {} }), 'unreadable'));
check('string version is unreadable', () => refuses(JSON.stringify({ liftbook: 'backup', version: '1', lifts: [] }), 'unreadable'));
check('a top-level array is unreadable', () => refuses('[]', 'unreadable'));

check('empty lifts: nothing to show', () => {
    const s = Y.computeStats(Y.parseBackup(backup([])).lifts, 2026);
    assert.equal(s.totalInFile, 0);
    assert.equal(s.lifts, 0);
});

check('no 2026 lifts: zero for the year, file range reported', () => {
    const { lifts } = Y.parseBackup(backup([lift('a', '2025-03-01', [mv('squat', ['100', '5'])]), lift('b', '2025-06-01', [])]));
    const s = Y.computeStats(lifts, 2026);
    assert.equal(s.lifts, 0);
    assert.equal(s.sets, null);
    assert.equal(s.totalInFile, 2);
    assert.deepEqual([s.fileFirst, s.fileLast], ['2025-03-01', '2025-06-01']);
    assert.deepEqual(Y.yearsInFile(lifts, 2026), { pick: 2025, years: [2025] });
});

check('year comes from the file, never past today, else today', () => {
    const lifts = [lift('a', '2025-03-01', []), lift('b', '2026-01-02', []), lift('c', '2031-01-01', [])];
    assert.deepEqual(Y.yearsInFile(lifts, 2026), { pick: 2026, years: [2026, 2025] });
    assert.deepEqual(Y.yearsInFile([lift('x', 'someday', [])], 2026), { pick: 2026, years: [] });
});

check('unparseable weights: heaviest only from clean numbers', () => {
    const { lifts } = Y.parseBackup(backup([lift('a', '2026-04-01', [
        mv('mystery', ['heavy', '5'], ['100kg', '3'], ['1,000', '1'], ['45+bw', '8'], ['bw', '10']),
        mv('curl', ['30', '10']),
    ])]));
    const s = Y.computeStats(lifts, 2026);
    assert.deepEqual([s.heaviest.weight, s.heaviest.movement], ['30', 'curl']);
    assert.equal(s.sets, 6);
});

check('no clean weights at all: heaviest hidden', () => {
    const { lifts } = Y.parseBackup(backup([lift('a', '2026-04-01', [mv('pull ups', ['bw', '8'], ['', '10'])])]));
    assert.equal(Y.computeStats(lifts, 2026).heaviest, null);
});

check('bodyweight-looking sets are reported as logged, no 1RM', () => {
    // dips logged as total weight: 230 is what was written, so it's the heaviest *logged*
    const { lifts } = Y.parseBackup(backup([lift('a', '2026-05-01', [mv('dips', ['230', '8']), mv('bench', ['185', '3'])])]));
    const s = Y.computeStats(lifts, 2026);
    assert.deepEqual([s.heaviest.weight, s.heaviest.reps, s.heaviest.movement], ['230', 8, 'dips']);
    assert.equal('oneRepMax' in s || 'e1rm' in s, false);
});

check('duplicate ids: first wins; lifts without ids dropped', () => {
    const { lifts } = Y.parseBackup(backup([
        lift('a', '2026-01-01', [mv('squat', ['100', '5'])], 'first'),
        lift('a', '2026-01-02', [mv('squat', ['500', '5'])], 'second'),
        { date: '2026-01-03', title: 'no id', movements: [] },
        { id: '', date: '2026-01-03', movements: [] },
        { id: 7, date: '2026-01-04', title: 9, movements: [] },
        'not a lift',
    ]));
    assert.deepEqual(lifts.map((l) => l.id), ['a', '7']);
    assert.equal(lifts[0].title, 'first');
    assert.equal(lifts[1].title, '9');
});

check('movements and sets cleaned like the app', () => {
    const { lifts } = Y.parseBackup(backup([lift('a', '2026-01-01', [
        { name: 5, sets: [{ weight: 100, reps: 5 }, null, 'x', { weight: true }] },
        null,
        { name: 'no sets' },
    ])]));
    assert.deepEqual(lifts[0].movements, [
        { name: '5', sets: [{ weight: '100', reps: '5' }, { weight: '', reps: '' }] },
        { name: 'no sets', sets: [] },
    ]);
});

check('busiest month hidden when no month has 2+ lifts', () => {
    const { lifts } = Y.parseBackup(backup([lift('a', '2026-01-01', []), lift('b', '2026-02-01', [])]));
    const s = Y.computeStats(lifts, 2026);
    assert.equal(s.month, null);
    assert.equal(s.movement, null);
    assert.equal(s.sets, null);
});

check('lifts without a readable date are counted as skipped', () => {
    const { lifts } = Y.parseBackup(backup([lift('a', '', []), lift('b', '03/04/2026', []), lift('c', '2026-03-04T10:00', [])]));
    const s = Y.computeStats(lifts, 2026);
    assert.equal(s.lifts, 1);
    assert.equal(s.noDate, 2);
});

check('share link round-trips just the numbers', () => {
    const { lifts } = Y.parseBackup(backup([lift('a', '2026-01-03', [mv('bench', ['135', '5'])], 'push'), lift('b', '2026-01-05', [mv('bench', ['140', '3'])])]));
    const s = Y.computeStats(lifts, 2026);
    const frag = Y.encodeShare(s, false);
    const back = Y.decodeShare(frag, 2026);
    assert.equal(back.lifts, 2);
    assert.equal(back.sets, 2);
    assert.equal(back.movement.name, 'bench');
    assert.equal(back.heaviest.weight, '140');
    assert.equal(back.demo, false);
    assert.equal(Y.decodeShare('r1=!!!', 2026), null);
    assert.equal(Y.decodeShare('r1=' + Buffer.from('{"y":2026,"n":-1}').toString('base64url'), 2026), null);
    assert.equal(Y.decodeShare('r1=' + Buffer.from('{"y":2030,"n":3}').toString('base64url'), 2026), null);
});

check('demo backup is marked and parses', () => {
    const demo = Y.demoBackup(2026);
    assert.equal(demo.demo, true);
    assert.ok(demo.lifts.every((l) => l.id.startsWith('demo-')));
    const s = Y.computeStats(Y.parseBackup(JSON.stringify(demo)).lifts, 2026);
    assert.ok(s.lifts > 0);
});

console.log(`\n${passed} passed`);
