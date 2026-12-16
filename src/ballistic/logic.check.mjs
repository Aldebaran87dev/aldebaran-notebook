// Runnable check for the Ballistic tab's pure logic. Invented data only.
// node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON src/ballistic/logic.check.mjs
import assert from "node:assert/strict";
import {
  countWords, wpm, effectiveWpm, isExcluded, startTarget, nextTarget, localDay, STEP_MODES,
  todayStep, dayScore, trend, nextPassage, defaultBookId, orpIndex, delayFor,
} from "./logic.js";
import { encodeContent, decodeContent, emptyLog, flush } from "./store.js";

assert.equal(countWords("  The quick  brown\nfox "), 4);
assert.equal(countWords(""), 0);
assert.equal(wpm(700, 168000), 250);
assert.equal(effectiveWpm(250, 4, 5), 200);
assert.deepEqual([99, 100, 1000, 1001].map(isExcluded), [true, false, false, true]);
assert.equal(nextTarget(275, 4, 5), 290);
assert.equal(nextTarget(275, 3, 5), 275);
assert.equal(nextTarget(275, 2, 5), 260);
assert.equal(nextTarget(275, 3, 4), 275);
assert.equal(nextTarget(890, 5, 5), 900);
assert.equal(nextTarget(155, 0, 4), 150);
assert.equal(startTarget([
  { mode: "page", wpm: 60, excluded: true },
  { mode: "rsvp", wpm: 300, excluded: false },
  { mode: "page", wpm: 250, excluded: false },
]), 275);
assert.equal(startTarget([]), null);
assert.equal(localDay(new Date(2026, 11, 16, 0, 5)), "2026-12-16");
assert.deepEqual(STEP_MODES, ["page", "rsvp", "page"]);

const R = [
  { day: "2026-12-15", mode: "page", effectiveWpm: 400, excluded: false, passageId: "1-0" },
  { day: "2026-12-16", mode: "page", effectiveWpm: 200, excluded: false, passageId: "1-1" },
  { day: "2026-12-16", mode: "rsvp", effectiveWpm: 300, excluded: false, passageId: "1-2" },
  { day: "2026-12-16", mode: "page", effectiveWpm: 150, excluded: true, passageId: "1-3" },
  { day: "2026-12-16", mode: "page", effectiveWpm: 220, excluded: false, passageId: "1-4" },
];
assert.equal(todayStep(R, "2026-12-16"), 3);
assert.equal(todayStep(R, "2026-12-15"), 1);
assert.equal(todayStep(R, "2026-12-17"), 0);
assert.equal(dayScore(R, "2026-12-16"), 210);
assert.equal(dayScore(R, "2026-12-17"), null);
assert.deepEqual(trend(R), [400, 210]);
assert.deepEqual(trend(R, 1), [210]);

const P = { passages: [{ id: "1-0", bookId: 1 }, { id: "1-1", bookId: 1 }, { id: "2-0", bookId: 2 }] };
const read = (...ids) => ids.map(passageId => ({ passageId }));
assert.deepEqual(nextPassage(P, read("1-0"), 1), { passage: P.passages[1], fromCurrent: true });
assert.deepEqual(nextPassage(P, [], 1), { passage: P.passages[0], fromCurrent: true });
assert.deepEqual(nextPassage(P, read("1-0", "1-1"), 1), { passage: P.passages[2], fromCurrent: false });
assert.deepEqual(nextPassage(P, [], 3), { passage: P.passages[0], fromCurrent: false });
assert.equal(nextPassage(P, read("1-0", "1-1", "2-0"), 1), null);
assert.equal(nextPassage({ passages: [] }, [], 1), null);

const books = [
  { id: 5, shelf: "nonfiction", block: 2, next: false, done: false },
  { id: 6, shelf: "nonfiction", block: 1, next: true, done: true },
  { id: 7, shelf: "nonfiction", block: 3, next: true, done: false },
  { id: 9, shelf: "nonfiction", block: 1, next: false, done: false },
];
assert.equal(defaultBookId(books), 7);
assert.equal(defaultBookId(books.map(b => ({ ...b, next: false }))), 9);
assert.equal(defaultBookId([]), null);

assert.deepEqual(["I", "word", "reading", "comprehension", "“word,”"].map(orpIndex), [0, 1, 2, 3, 1]);
assert.equal(delayFor("word", 200), 200);
assert.equal(delayFor("end.", 200), 400);
assert.equal(delayFor("pause,", 200), 300);
assert.equal(Math.round(delayFor("extraordinary", 200)), 260);

assert.deepEqual(decodeContent(encodeContent({ t: "é — ’" })), { t: "é — ’" });
assert.deepEqual(emptyLog(), { version: 1, currentBookId: null, rsvpTarget: null, results: [] });

const conflict = status => Object.assign(new Error("x"), { status });
let gets = 0;
const get = async () => ({ data: emptyLog(), sha: `s${++gets}` });
const puts = [];
const out = await flush({
  get,
  put: async (data, sha) => { puts.push({ data, sha }); if (puts.length === 1) throw conflict(409); return "s9"; },
  queue: [l => ({ ...l, results: [...l.results, { passageId: "1-0" }] })],
});
assert.equal(puts.length, 2);
assert.equal(puts[1].sha, "s2");
assert.equal(puts[1].data.results.length, 1);
assert.equal(out.sha, "s9");
const created = await flush({
  get: async () => ({ data: null, sha: null }),
  put: async (d, sha) => { assert.equal(sha, null); return "n1"; },
  queue: [l => ({ ...l, currentBookId: 7 })],
});
assert.equal(created.data.currentBookId, 7);
await assert.rejects(flush({ get, put: async () => { throw conflict(409); }, queue: [] }));
let calls = 0;
await assert.rejects(flush({ get, put: async () => { calls++; throw conflict(500); }, queue: [] }));
assert.equal(calls, 1);
console.log("ok");
