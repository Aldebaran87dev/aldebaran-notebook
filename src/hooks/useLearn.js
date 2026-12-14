import { useState, useCallback } from "react";
import { LEARN_DEFAULTS } from "../constants";

// READ ONLY, like useBrief. The quiz session is the only writer of learn.json,
// so this tab and a quiz can never overwrite each other.
export function useLearn() {
  const [learn, setLearn]     = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);

  const load = useCallback(async () => {
    const pat   = localStorage.getItem("nb_pat")   || "";
    const owner = localStorage.getItem("nb_owner") || LEARN_DEFAULTS.owner;
    const repo  = localStorage.getItem("nb_repo")  || LEARN_DEFAULTS.repo;
    if (!pat) return;
    setLoading(true); setError(null);
    try {
      const url = `https://api.github.com/repos/${owner}/${repo}/contents/${LEARN_DEFAULTS.path}?ref=${LEARN_DEFAULTS.branch}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${pat}`, Accept: "application/vnd.github+json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`GitHub GET failed: ${res.status}`);
      const json  = await res.json();
      const raw   = atob(json.content.replace(/\n/g, ""));
      const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
      setLearn(JSON.parse(new TextDecoder().decode(bytes)));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  return { learn, loading, error, load };
}
