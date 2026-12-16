import { useState, useRef, useCallback } from "react";
import { BALLISTIC_DEFAULTS } from "../constants";
import { ghGet, ghPut, emptyLog, flush } from "../ballistic/store";

function getConfig() {
  return {
    pat:   localStorage.getItem("nb_pat")   || "",
    owner: localStorage.getItem("nb_owner") || BALLISTIC_DEFAULTS.owner,
    repo:  localStorage.getItem("nb_repo")  || BALLISTIC_DEFAULTS.repo,
  };
}

const EMPTY_POOL = { version: 1, books: {}, passages: [] };

// The pool is read only. Log changes are queued and flushed one at a time; a failed flush
// keeps its queue, so the next save sends those changes too and no result is lost.
export function useBallistic() {
  const [pool, setPool]       = useState(null);
  const [log, setLog]         = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const queue = useRef([]);
  const chain = useRef(Promise.resolve());

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const cfg = getConfig();
      const [p, l] = await Promise.all([ghGet(cfg, BALLISTIC_DEFAULTS.poolPath), ghGet(cfg, BALLISTIC_DEFAULTS.logPath)]);
      setPool(p.data || EMPTY_POOL);
      setLog(l.data || emptyLog());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(apply => {
    queue.current.push(apply);
    chain.current = chain.current.then(async () => {
      const batch = [...queue.current];
      if (!batch.length) return;
      const cfg = getConfig();
      try {
        const { data } = await flush({
          get: () => ghGet(cfg, BALLISTIC_DEFAULTS.logPath),
          put: (d, sha) => ghPut(cfg, BALLISTIC_DEFAULTS.logPath, d, sha, "ballistic: log update"),
          queue: batch,
        });
        queue.current = queue.current.slice(batch.length);
        setLog(data); setError(null);
      } catch (e) {
        setError(e.message);
      }
    });
    return chain.current;
  }, []);

  return { pool, log, loading, error, load, save };
}
