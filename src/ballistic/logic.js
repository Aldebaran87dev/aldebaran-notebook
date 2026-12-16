// Pure logic for the Ballistic speed-reading tab. No React, no network, no import.meta:
// logic.check.mjs runs this file under Node.

export const STEP_MODES = ["page", "rsvp", "page"];

const round5 = n => Math.round(n / 5) * 5;
const clamp = n => Math.min(900, Math.max(150, n));

export function countWords(text) {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}

export function wpm(words, ms) {
  return ms > 0 ? Math.round(words / (ms / 60000)) : 0;
}

// A page read under 15 seconds is an abort (Ted 2026-12-16): it is not logged or scored,
// and the passage comes back next time.
export function isAbort(ms) {
  return ms < 15000;
}

export function effectiveWpm(w, correct, total) {
  return total > 0 ? Math.round(w * correct / total) : 0;
}

// A page read this slow or this fast was interrupted or skimmed: it is logged but not scored.
export function isExcluded(w) {
  return w < 100 || w > 1000;
}

export function startTarget(results) {
  const first = results.find(r => r.mode === "page" && !r.excluded);
  return first ? clamp(round5(first.wpm * 1.1)) : null;
}

export function nextTarget(target, correct, total) {
  if (!(total > 0)) return target;
  const ratio = correct / total;
  const factor = ratio >= 0.8 ? 1.05 : ratio >= 0.6 ? 1 : 0.95;
  return clamp(round5(target * factor));
}

export function localDay(date) {
  const p = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function todayStep(results, day) {
  return Math.min(3, results.filter(r => r.day === day).length);
}

export function dayScore(results, day) {
  const page = results.filter(r => r.day === day && r.mode === "page" && !r.excluded);
  if (!page.length) return null;
  return Math.round(page.reduce((s, r) => s + r.effectiveWpm, 0) / page.length);
}

export function trend(results, n = 14) {
  const days = [...new Set(results.filter(r => r.mode === "page" && !r.excluded).map(r => r.day))].sort();
  return days.map(d => dayScore(results, d)).slice(-n);
}

// `books`, when given, drops passages of books marked done before the next morning run does.
export function nextPassage(pool, results, currentBookId, books) {
  const read = new Set(results.map(r => r.passageId));
  const done = new Set((books || []).filter(b => b.done).map(b => b.id));
  const unread = (pool?.passages || []).filter(p => !read.has(p.id) && !done.has(p.bookId)
    && countWords(p.text) > 0 && p.questions?.length > 0);
  const cur = unread.find(p => p.bookId === currentBookId);
  if (cur) return { passage: cur, fromCurrent: true };
  return unread.length ? { passage: unread[0], fromCurrent: false } : null;
}

// Same rule as the generator's pick_current when no book has been picked.
export function defaultBookId(books) {
  const open = books.filter(b => !b.done);
  const next = open.find(b => b.next);
  if (next) return next.id;
  let best = null;
  for (const b of open) {
    if (b.shelf === "nonfiction" && b.block != null && (best === null || b.block < best.block)) best = b;
  }
  return best ? best.id : null;
}

// Ported unchanged from the Ballistic prototype (ballistic-rsvp.jsx).
export function orpIndex(w) {
  const len = w.replace(/[^A-Za-z0-9]/g, "").length || w.length;
  if (len <= 1) return 0;
  if (len <= 5) return 1;
  if (len <= 9) return 2;
  return 3;
}

export function delayFor(word, baseMs) {
  let m = 1;
  if (/[.!?;:]["')\]]?$/.test(word)) m = 2.0;
  else if (/,["')\]]?$/.test(word)) m = 1.5;
  if (word.length > 9) m += 0.3;
  return baseMs * m;
}

// The book the drill is on: the log's pick while that book is not done, else the default.
// Same rule as the generator's pick_current, so the app and the pool agree.
export function currentBookOf(log, books) {
  const id = log?.currentBookId ?? null;
  if (!books.length) return id;   // reading list not loaded yet: keep the saved pick
  return books.some(b => b.id === id && !b.done) ? id : defaultBookId(books);
}

// Append a finished passage's result and move the RSVP target. A passage already in the
// log is left alone, so a retried or replayed save never counts one passage twice.
export function applyResult(log, record, runTarget) {
  if (log.results.some(r => r.passageId === record.passageId)) return log;
  const results = [...log.results, record];
  let rsvpTarget = log.rsvpTarget;
  if (record.mode === "rsvp") rsvpTarget = nextTarget(runTarget, record.correct, record.total);
  else if (rsvpTarget == null) rsvpTarget = startTarget(results);
  return { ...log, results, rsvpTarget };
}

// A queued log change as plain data, so the queue can be kept in localStorage across a
// reload. kind "result" appends a finished passage; kind "book" sets the current book.
export function applyOp(log, op) {
  if (op.kind === "result") return applyResult(log, op.record, op.runTarget);
  if (op.kind === "book") return { ...log, currentBookId: op.id };
  return log;
}
