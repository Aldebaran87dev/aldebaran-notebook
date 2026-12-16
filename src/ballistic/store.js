// GitHub contents API read/write for the Ballistic tab, plus the log flush with one retry.
// No React and no constants import: logic.check.mjs runs this file under Node.

export function encodeContent(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj, null, 2));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeContent(b64) {
  const raw = atob(b64.replace(/\n/g, ""));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
}

const url = (cfg, path) => `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path}`;
const headers = cfg => ({ Authorization: `Bearer ${cfg.pat}`, Accept: "application/vnd.github+json" });
const fail = (what, status) => Object.assign(new Error(`GitHub ${what} failed: ${status}`), { status });

export async function ghGet(cfg, path) {
  const res = await fetch(url(cfg, path), { headers: headers(cfg), cache: "no-store" });
  if (res.status === 404) return { data: null, sha: null };
  if (!res.ok) throw fail("GET", res.status);
  const json = await res.json();
  let content = json.content;
  if (json.encoding === "none" || (!content && json.size > 0)) {
    // Past 1 MB the contents API sends no content; the blob API has it.
    const blob = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/blobs/${json.sha}`,
                             { headers: headers(cfg), cache: "no-store" });
    if (!blob.ok) throw fail("GET", blob.status);
    content = (await blob.json()).content;
  }
  return { data: decodeContent(content), sha: json.sha };
}

export async function ghPut(cfg, path, data, sha, message) {
  const body = { message, content: encodeContent(data) };
  if (sha) body.sha = sha;
  const res = await fetch(url(cfg, path), {
    method: "PUT",
    headers: { ...headers(cfg), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw fail("PUT", res.status);
  return (await res.json()).content.sha;
}

export function emptyLog() {
  return { version: 1, currentBookId: null, rsvpTarget: null, results: [] };
}

// Apply every queued change to a fresh copy of the log and write it. A 409 or 422 means the
// log moved under us: read it again, re-apply, write once more. Anything else throws.
export async function flush({ get, put, queue }) {
  const attempt = async () => {
    const { data, sha } = await get();
    const next = queue.reduce((log, apply) => apply(log), data ?? emptyLog());
    return { data: next, sha: await put(next, sha) };
  };
  try {
    return await attempt();
  } catch (e) {
    if (e.status !== 409 && e.status !== 422) throw e;
    return attempt();
  }
}
