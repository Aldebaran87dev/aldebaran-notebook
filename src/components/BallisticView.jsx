import { useState, useRef, useEffect } from 'react';
import { S, ENTRY } from '../styles';
import {
  STEP_MODES, countWords, wpm, effectiveWpm, isExcluded, startTarget,
  localDay, todayStep, dayScore, trend, nextPassage, currentBookOf, isAbort,
} from '../ballistic/logic';
import BallisticQuiz, { READ_FONT } from './BallisticQuiz';
import BallisticRsvp from './BallisticRsvp';

// Daily drill: page read, RSVP drill, page read, each followed by a quiz. Data is fetched
// at run time from the private repo; no reading-list data lives in this file.
// Screens: home | picker | read | rsvp | quiz.
export default function BallisticView(props) {
  const top = useRef(null);
  return <div ref={top}><BallisticScreens {...props} topRef={top} /></div>;
}

function BallisticScreens({ bl, books, topRef }) {
  const [screen, setScreen] = useState('home');
  const [run, setRun] = useState(null);       // { passage, mode, ms, target }
  const [aborted, setAborted] = useState(false);

  // `main` in App.jsx is the scroll container; a new screen starts at its top, not where
  // the last screen was scrolled to.
  useEffect(() => { topRef.current?.closest('main')?.scrollTo(0, 0); }, [screen]);

  if (!bl.log || !bl.pool) {
    return <div style={note}>{bl.loading ? 'LOADING···' : 'Add a GitHub PAT in Settings, then reload.'}</div>;
  }

  const results = bl.log.results;
  const today = localDay(new Date());
  const step = todayStep(results, today);
  const currentId = currentBookOf(bl.log, books);
  const current = books.find(b => b.id === currentId);
  const next = nextPassage(bl.pool, results, currentId, books);
  const target = bl.log.rsvpTarget ?? startTarget(results) ?? 250;

  function start() {
    setAborted(false);
    const mode = STEP_MODES[step];
    setRun({ passage: next.passage, mode, target, ms: 0 });
    setScreen(mode === 'page' ? 'read' : 'rsvp');
  }

  function finishQuiz({ correct, total }) {
    const { passage, mode, ms } = run;
    const words = countWords(passage.text);
    const w = mode === 'page' ? wpm(words, ms) : run.target;
    const record = {
      at: new Date().toISOString(), day: localDay(new Date()), passageId: passage.id, mode, words, ms, wpm: w,
      correct, total, effectiveWpm: effectiveWpm(w, correct, total), excluded: mode === 'page' ? isExcluded(w) || total === 0 : false,
    };
    const runTarget = run.target;
    bl.save({ kind: 'result', record, runTarget });
  }

  if (screen === 'picker') {
    const open = books.filter(b => !b.done);
    const ordered = [...open.filter(b => b.next), ...open.filter(b => !b.next)];
    return (
      <div style={{ padding: '8px 16px' }}>
        <button onClick={() => setScreen('home')} style={linkBtn}>← BACK</button>
        {ordered.map(b => (
          <button key={b.id} onClick={() => { bl.save({ kind: 'book', id: b.id }); setScreen('home'); }}
            style={{ ...row, borderColor: b.id === currentId ? S.accent : S.border }}>
            <div style={{ fontSize: 14, color: ENTRY.title }}>{b.title}</div>
            <div style={{ fontSize: 11, color: ENTRY.body, marginTop: 2 }}>{b.author}{b.next ? ' · next' : ''}</div>
          </button>
        ))}
      </div>
    );
  }

  if (screen === 'read') {
    return <PageRead passage={run.passage} onDone={ms => {
      if (isAbort(ms)) { setRun(null); setAborted(true); setScreen('home'); return; }
      setRun(r => ({ ...r, ms })); setScreen('quiz');
    }} />;
  }

  if (screen === 'rsvp') {
    return (
      <div>
        <PassageHead passage={run.passage} />
        <BallisticRsvp text={run.passage.text} wpm={run.target}
          onDone={({ ms }) => { setRun(r => ({ ...r, ms })); setScreen('quiz'); }} />
      </div>
    );
  }

  if (screen === 'quiz') {
    return <BallisticQuiz key={run.passage.id} questions={run.passage.questions} onFinish={finishQuiz}
      onContinue={() => { setRun(null); setScreen('home'); }} />;
  }

  // Home
  const scores = trend(results);
  const todays = results.filter(r => r.day === today);
  return (
    <div style={{ padding: 16 }}>
      <div style={label}>CURRENT BOOK</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 15, color: ENTRY.title }}>{current ? current.title : 'None picked'}</div>
          {current && <div style={{ fontSize: 11, color: ENTRY.body, marginTop: 2 }}>{current.author}</div>}
        </div>
        <button onClick={() => setScreen('picker')} style={smallBtn}>CHANGE</button>
      </div>

      {next && !next.fromCurrent && step < 3 && (
        <div style={{ ...note, padding: '14px 0 0', textAlign: 'left' }}>
          Passages for this book arrive after the next morning run on the Mac. Today uses other passages.
        </div>
      )}

      {aborted && (
        <div style={{ ...note, padding: '14px 0 0', textAlign: 'left' }}>
          Under 15 seconds: that read did not count. The same passage is ready again.
        </div>
      )}

      {step < 3 ? (
        <button onClick={start} disabled={!next} style={{ ...bigBtn, opacity: next ? 1 : 0.4 }}>
          START · {STEP_MODES[step] === 'rsvp' ? `RSVP AT ${target} WPM` : 'PAGE READ'} · {step + 1}/3
        </button>
      ) : (
        <div style={{ marginTop: 22, padding: 14, background: S.surface2, borderRadius: 6 }}>
          <div style={label}>DONE FOR TODAY</div>
          <div style={{ fontSize: 26, color: S.accent, marginTop: 6 }}>{dayScore(results, today) ?? '—'} <span style={{ fontSize: 11, color: S.muted }}>EFFECTIVE WPM</span></div>
        </div>
      )}
      {!next && step < 3 && <div style={{ ...note, padding: '12px 0 0' }}>No passages yet. The pool fills each morning on the Mac.</div>}

      {todays.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <div style={label}>TODAY</div>
          {todays.map((r, i) => (
            <div key={i} style={{ fontSize: 12, color: ENTRY.body, padding: '6px 0', borderBottom: `1px solid ${S.border}` }}>
              {r.mode === 'page' ? 'Page' : 'RSVP'} · {r.wpm} WPM · {r.correct}/{r.total} · effective {r.effectiveWpm}{r.excluded ? ' · not scored' : ''}
            </div>
          ))}
          <div style={{ fontSize: 11, color: S.muted, marginTop: 6 }}>RSVP target now {bl.log.rsvpTarget ?? '—'} WPM</div>
        </div>
      )}

      <div style={{ marginTop: 22 }}>
        <div style={label}>LAST DAY SCORE · TREND</div>
        <div style={{ fontSize: 13, color: ENTRY.body, marginTop: 6, lineHeight: 1.8 }}>
          {scores.length ? scores.map((s, i) => (
            <span key={i} style={{ color: i === scores.length - 1 ? S.accent : ENTRY.body }}>{s}{i < scores.length - 1 ? ' · ' : ''}</span>
          )) : 'No scored sessions yet.'}
        </div>
      </div>
    </div>
  );
}

function PassageHead({ passage }) {
  return (
    <div style={{ padding: '16px 16px 0' }}>
      <div style={{ fontSize: 16, color: ENTRY.title, fontFamily: READ_FONT }}>{passage.title}</div>
      <div style={{ fontSize: 11, color: S.muted, marginTop: 4 }}>AI-written practice text · {countWords(passage.text)} words</div>
    </div>
  );
}

// Timed page read. Time the app spends hidden (phone locked, app switched) is left out.
function PageRead({ passage, onDone }) {
  const [startedAt, setStartedAt] = useState(null);
  const hiddenMs = useRef(0);
  const hiddenAt = useRef(null);

  useEffect(() => {
    if (startedAt == null) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current != null) { hiddenMs.current += Date.now() - hiddenAt.current; hiddenAt.current = null; }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [startedAt]);

  return (
    <div>
      <PassageHead passage={passage} />
      {startedAt == null ? (
        <div style={{ padding: 16 }}>
          <button onClick={() => setStartedAt(Date.now())} style={bigBtn}>START READING</button>
        </div>
      ) : (
        <div style={{ padding: 16 }}>
          {passage.text.split(/\n\s*\n/).map((para, i) => (
            <p key={i} style={{ fontFamily: READ_FONT, fontSize: 18, lineHeight: 1.55, color: S.text, margin: '0 0 14px' }}>{para}</p>
          ))}
          <button onClick={() => onDone(Date.now() - startedAt - hiddenMs.current)} style={bigBtn}>DONE</button>
        </div>
      )}
    </div>
  );
}

const label = { fontSize: 10, letterSpacing: 1.5, color: S.muted };
const note = { textAlign: 'center', padding: 48, color: S.muted, fontSize: 12, lineHeight: 1.8 };
const bigBtn = {
  display: 'block', width: '100%', marginTop: 22, minHeight: 52, background: 'none',
  border: `1px solid ${S.accent}`, borderRadius: 6, color: S.accent, fontFamily: S.font,
  fontSize: 12, letterSpacing: 1.5, cursor: 'pointer',
};
const smallBtn = {
  minHeight: 44, padding: '0 14px', background: 'none', border: `1px solid ${S.border}`,
  borderRadius: 6, color: S.muted, fontFamily: S.font, fontSize: 11, letterSpacing: 1.5, cursor: 'pointer',
};
const linkBtn = { ...smallBtn, border: 'none', padding: 0, marginBottom: 6 };
const row = {
  display: 'block', width: '100%', textAlign: 'left', padding: '12px', marginBottom: 8, minHeight: 44,
  background: S.surface2, border: '1px solid', borderRadius: 6, fontFamily: S.font, cursor: 'pointer',
};
