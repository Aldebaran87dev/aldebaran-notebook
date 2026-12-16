import { useState, useRef, useEffect } from 'react';
import { S } from '../styles';

// One question per screen, no way back to the passage. onFinish fires once, after the
// last pick, so the result is saved even if the review screen is never closed.
export default function BallisticQuiz({ questions, onFinish, onContinue }) {
  const qs = questions || [];
  const [picks, setPicks] = useState([]);
  const finished = useRef(false);
  const done = picks.length >= qs.length;

  // A passage with no questions still finishes, once, so it is logged and not served again.
  useEffect(() => {
    if (!qs.length && !finished.current) { finished.current = true; onFinish({ correct: 0, total: 0 }); }
  }, []);

  function pick(i) {
    if (finished.current || picks.length >= qs.length) return;   // a fast double tap
    const next = [...picks, i];
    setPicks(next);
    if (next.length === qs.length) {
      finished.current = true;
      onFinish({ correct: next.filter((p, k) => p === qs[k].answer).length, total: qs.length });
    }
  }

  if (!done) {
    const q = qs[picks.length];
    return (
      <div style={{ padding: 16 }}>
        <div style={label}>QUESTION {picks.length + 1} / {qs.length}</div>
        <div style={{ fontSize: 16, lineHeight: 1.5, color: S.text, margin: '12px 0 18px', fontFamily: READ_FONT }}>{q.q}</div>
        {q.options.map((o, i) => (
          <button key={i} onClick={() => pick(i)} style={optBtn}>{o}</button>
        ))}
      </div>
    );
  }

  const correct = picks.filter((p, k) => p === qs[k].answer).length;
  return (
    <div style={{ padding: 16 }}>
      <div style={label}>SCORE</div>
      <div style={{ fontSize: 28, color: S.accent, margin: '6px 0 16px' }}>{correct} / {qs.length}</div>
      {qs.map((q, k) => (
        <div key={k} style={{ borderBottom: `1px solid ${S.border}`, padding: '10px 0', fontFamily: READ_FONT }}>
          <div style={{ fontSize: 14, color: S.text, lineHeight: 1.45 }}>{q.q}</div>
          <div style={{ fontSize: 13, color: S.success, marginTop: 4 }}>✓ {q.options[q.answer]}</div>
          {picks[k] !== q.answer && (
            <div style={{ fontSize: 13, color: S.danger, marginTop: 2 }}>✗ {q.options[picks[k]]}</div>
          )}
        </div>
      ))}
      <button onClick={onContinue} style={{ ...optBtn, textAlign: 'center', color: S.accent, borderColor: S.accent, marginTop: 18 }}>CONTINUE</button>
    </div>
  );
}

export const READ_FONT = "-apple-system, system-ui, 'Helvetica Neue', sans-serif";

const label = { fontSize: 10, letterSpacing: 1.5, color: S.muted };

const optBtn = {
  display: 'block', width: '100%', textAlign: 'left', minHeight: 48, padding: '12px 14px',
  marginBottom: 10, background: S.surface2, border: `1px solid ${S.border}`, borderRadius: 6,
  color: S.text, fontFamily: READ_FONT, fontSize: 15, lineHeight: 1.4, cursor: 'pointer',
};
