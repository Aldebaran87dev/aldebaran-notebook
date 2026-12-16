import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { BALLISTIC_DEFAULTS } from "../constants";
import { ghGet, ghPut, emptyLog, flush } from "../ballistic/store";
import { applyOp } from "../ballistic/logic";

function getConfig() {
  return {
    pat:   localStorage.getItem("nb_pat")   || "",
    owner: localStorage.getItem("nb_owner") || BALLISTIC_DEFAULTS.owner,
    repo:  localStorage.getItem("nb_repo")  || BALLISTIC_DEFAULTS.repo,
  };
}

const EMPTY_POOL = { version: 1, books: {}, passages: [] };
const PENDING_KEY = `ballistic_pending:${BALLISTIC_DEFAULTS.logPath}`;

function readPending() {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY)) || []; } catch { return []; }
}

// The pool is read only. Log changes are plain-data ops (see applyOp), kept in
// localStorage until GitHub has them, so neither a failed save nor a reload loses a
// result. Flushes run one at a time; a load never puts back a log older than a save.
export function useBallistic() {
  const [pool, setPool]       = useState(null);
  const [log, setLog]         = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const [pending, setPending] = useState(readPending);
  const queue = useRef(pending);
  const chain = useRef(Promise.resolve());
  const saves = useRef(0);          // bumps on every successful flush

  const setQueue = q => {
    queue.current = q;
    localStorage.setItem(PENDING_KEY, JSON.stringify(q));
    setPending(q);
  };

  const flushQueue = useCallback(() => {
    chain.current = chain.current.then(async () => {
      const batch = [...queue.current];
      if (!batch.length) return;
      const cfg = getConfig();
      try {
        const { data } = await flush({
          get: () => ghGet(cfg, BALLISTIC_DEFAULTS.logPath),
          put: (d, sha) => ghPut(cfg, BALLISTIC_DEFAULTS.logPath, d, sha, "ballistic: log update"),
          queue: batch.map(op => log => applyOp(log, op)),
        });
        setQueue(queue.current.slice(batch.length));
        saves.current += 1;
        setLog(data); setError(null);
      } catch (e) {
        setError(`Not saved yet (${e.message}). It is kept on this phone and retried.`);
      }
    });
    return chain.current;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await chain.current;
      const seen = saves.current;
      const cfg = getConfig();
      const [p, l] = await Promise.all([ghGet(cfg, BALLISTIC_DEFAULTS.poolPath), ghGet(cfg, BALLISTIC_DEFAULTS.logPath)]);
      setPool(p.data || EMPTY_POOL);
      // A save that finished while these GETs ran wrote a newer log: keep that one.
      if (saves.current === seen) setLog(l.data || emptyLog());
      if (queue.current.length) flushQueue();
      else setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [flushQueue]);

  const save = useCallback(op => {
    setQueue([...queue.current, op]);
    return flushQueue();
  }, [flushQueue]);

  // What the screen shows: the saved log with every unsaved op applied.
  const shown = useMemo(() => (log ? pending.reduce(applyOp, log) : log), [log, pending]);

  return { pool, log: shown, loading, error, load, save };
}
