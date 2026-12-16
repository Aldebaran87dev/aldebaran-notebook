import { useState, useRef, useEffect } from 'react';
import { S } from '../styles';
import { orpIndex, delayFor } from '../ballistic/logic';

// RSVP drill, ported from the Ballistic prototype: one word at a time with its optimal
// recognition point (ORP) letter held in a fixed column. Tap the word to pause or resume.
// onDone gets the playing time, with paused time left out.
export default function BallisticRsvp({ text, wpm, onDone }) {
  const words = useRef(text.split(/\s+/).filter(Boolean)).current;
  const [idx, setIdx] = useState(0);
  const [state, setState] = useState('ready');        // ready | playing | paused | done
  const timer = useRef(null);
  const playedMs = useRef(0);
  const playStart = useRef(0);
  const doneOnce = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (state !== 'playing') return;
    if (idx >= words.length) {
      playedMs.current += Date.now() - playStart.current;
      setState('done');
      if (!doneOnce.current) { doneOnce.current = true; onDone({ ms: playedMs.current }); }
      return;
    }
    timer.current = setTimeout(() => setIdx(i => i + 1), delayFor(words[idx], 60000 / wpm));
    return () => clearTimeout(timer.current);
  }, [state, idx]);

  // A locked phone or a switch to another app pauses the drill, so hidden time is not logged.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'hidden' && state === 'playing') pause(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [state]);

  function play()  { playStart.current = Date.now(); setState('playing'); }
  function pause() { playedMs.current += Date.now() - playStart.current; setState('paused'); }
  function toggle() { if (state === 'playing') pause(); else if (state === 'paused' || state === 'ready') play(); }
  function back()  { setIdx(i => Math.max(0, i - 10)); }

  const word = words[Math.min(idx, words.length - 1)] || '';
  const o = orpIndex(word);
  const COL = 6;   // the ORP letter always sits in this character column
  const pad = Math.max(0, COL - o);

  return (
    <div style={{ padding: 16 }}>
      <div style={{ fontSize: 10, letterSpacing: 1.5, color: S.muted }}>RSVP · {wpm} WPM</div>
      <div onClick={toggle} style={{
        margin: '24px 0', padding: '28px 0', background: S.surface, border: `1px solid ${S.border}`,
        borderRadius: 6, fontFamily: S.font, fontSize: 30, whiteSpace: 'pre', overflow: 'hidden',
        cursor: 'pointer', userSelect: 'none', minHeight: 44,
      }}>
        <div style={{ color: S.muted, fontSize: 12, lineHeight: 1 }}>{' '.repeat(COL)}▾</div>
        {state === 'ready'
          ? <div style={{ color: S.muted, fontSize: 16, textAlign: 'center', whiteSpace: 'normal' }}>Tap to start</div>
          : <div>{' '.repeat(pad)}<span style={{ color: S.text }}>{word.slice(0, o)}</span><span style={{ color: '#e8c547' }}>{word[o]}</span><span style={{ color: S.text }}>{word.slice(o + 1)}</span></div>}
        <div style={{ color: S.muted, fontSize: 12, lineHeight: 1 }}>{' '.repeat(COL)}▴</div>
      </div>
      <div style={{ height: 3, background: S.border, borderRadius: 2 }}>
        <div style={{ height: 3, width: `${words.length ? Math.round(100 * idx / words.length) : 100}%`, background: S.accent, borderRadius: 2 }} />
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        <button onClick={back} disabled={state === 'done'} style={btn}>◂ BACK 10</button>
        <button onClick={toggle} disabled={state === 'done'} style={{ ...btn, color: S.accent, borderColor: S.accent }}>
          {state === 'playing' ? 'PAUSE' : state === 'paused' ? 'RESUME' : state === 'ready' ? 'START' : 'DONE'}
        </button>
      </div>
    </div>
  );
}

const btn = {
  flex: 1, minHeight: 44, background: 'none', border: `1px solid ${S.border}`, borderRadius: 6,
  color: S.muted, fontFamily: S.font, fontSize: 11, letterSpacing: 1.5, cursor: 'pointer',
};
