// Runnable check for the Ballistic tab's pure logic. Invented data only.
// node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON src/ballistic/logic.check.mjs
import assert from "node:assert/strict";
import {
  countWords, wpm, effectiveWpm, isExcluded, startTarget, nextTarget, localDay, STEP_MODES,
  todayStep, dayScore, trend, nextPassage, defaultBookId, orpIndex, delayFor, currentBookOf, applyResult, isAbort, applyOp,
} from "./logic.js";
import { encodeContent, decodeContent, emptyLog, flush, ghGet } from "./store.js";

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

const servable = { text: "some words", questions: [{}] };
const P = { passages: [{ id: "1-0", bookId: 1, ...servable }, { id: "1-1", bookId: 1, ...servable }, { id: "2-0", bookId: 2, ...servable }] };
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
// Review fix 2: a current book marked done falls back to the default, as the generator does.
assert.equal(currentBookOf({ currentBookId: 6 }, books), 7);
assert.equal(currentBookOf({ currentBookId: 9 }, books), 9);
assert.equal(currentBookOf({ currentBookId: null }, books), 7);

// Review fix 1: a result is appended once per passage, whatever retries or queues replay it.
const rec = { passageId: "1-0", mode: "page", wpm: 250, excluded: false, correct: 4, total: 5 };
const once = applyResult(emptyLog(), rec, 250);
assert.equal(once.results.length, 1);
assert.equal(once.rsvpTarget, 275);
assert.equal(applyResult(once, rec, 250), once);
const rs = applyResult(once, { ...rec, passageId: "1-1", mode: "rsvp" }, 275);
assert.equal(rs.rsvpTarget, 290);
// Review minors (Ted 2026-12-16).
// A page read under 15 seconds is an abort: not logged, not scored.
assert.equal(isAbort(14999), true);
assert.equal(isAbort(15000), false);
assert.equal(wpm(700, 0), 0);
// Passages of a book marked done are not served, even before the next morning run.
const withDone = [{ id: 1, done: true }, { id: 2, done: false }];
assert.deepEqual(nextPassage(P, [], 1, withDone), { passage: P.passages[2], fromCurrent: false });
assert.equal(nextPassage(P, [{ passageId: "2-0" }], 1, withDone), null);
// Past 1 MB the contents API sends no content: ghGet reads the blob instead.
const realFetch = globalThis.fetch;
const urls = [];
globalThis.fetch = async u => {
  urls.push(u);
  const body = u.includes("/git/blobs/") ? { content: encodeContent({ big: true }), encoding: "base64" }
                                         : { content: "", encoding: "none", sha: "abc", size: 2000000 };
  return { ok: true, status: 200, json: async () => body };
};
assert.deepEqual(await ghGet({ pat: "t", owner: "o", repo: "r" }, "big.json"), { data: { big: true }, sha: "abc" });
assert.ok(urls[1].endsWith("/repos/o/r/git/blobs/abc"));
globalThis.fetch = realFetch;
// /code-review fixes (2026-12-16).
// A zero-question quiz never divides by zero and never moves the target.
assert.equal(effectiveWpm(250, 0, 0), 0);
assert.equal(nextTarget(275, 0, 0), 275);
// While the reading list has not loaded, the saved pick stands.
assert.equal(currentBookOf({ currentBookId: 42 }, []), 42);
assert.equal(currentBookOf({}, []), null);
// Passages with no text or no questions are never served.
const bad = { passages: [{ id: "9-0", bookId: 9, text: "", questions: [{}] }, { id: "9-1", bookId: 9, text: "a b", questions: [] },
                         { id: "9-2", bookId: 9, text: "a b", questions: [{}] }] };
assert.equal(nextPassage(bad, [], 9).passage.id, "9-2");
// Queued changes are plain data, so they survive a reload; applying one twice changes nothing.
const op1 = { kind: "result", record: rec, runTarget: 250 };
const op2 = { kind: "book", id: 7 };
const after = [op1, op2, op1].reduce(applyOp, emptyLog());
assert.equal(after.results.length, 1);
assert.equal(after.currentBookId, 7);
assert.deepEqual(JSON.parse(JSON.stringify(op1)), op1);
console.log("ok");
