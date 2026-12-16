// Pure logic for the Ballistic speed-reading tab. No React, no network, no import.meta:
// logic.check.mjs runs this file under Node.

export const STEP_MODES = ["page", "rsvp", "page"];

const round5 = n => Math.round(n / 5) * 5;
const clamp = n => Math.min(900, Math.max(150, n));

export function countWords(text) {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}

export function wpm(words, ms) {
  return Math.round(words / (ms / 60000));
}

export function effectiveWpm(w, correct, total) {
  return Math.round(w * correct / total);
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

export function nextPassage(pool, results, currentBookId) {
  const read = new Set(results.map(r => r.passageId));
  const unread = (pool?.passages || []).filter(p => !read.has(p.id));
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
