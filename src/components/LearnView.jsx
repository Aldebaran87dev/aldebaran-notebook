import { S, ENTRY } from '../styles';
import { LEARN_DEFAULTS } from '../constants';

// The prompt names the branch and the rules file itself. The link's branch
// parameter alone is not enough: a test session started on main, so it never
// saw the rules on the learn branch (2026-12-14).
const QUIZ_PROMPT =
  'This is a learning session. Skip the cloud startup steps. Check out the learn branch, ' +
  'read its CLAUDE.md and follow it. Quiz me on my current lesson and save the result to the learn branch.';

const QUIZ_URL =
  `claude://code/new?q=${encodeURIComponent(QUIZ_PROMPT)}` +
  `&repo=${encodeURIComponent(`${LEARN_DEFAULTS.owner}/${LEARN_DEFAULTS.repo}`)}` +
  `&branch=${LEARN_DEFAULTS.branch}`;

const button = color => ({
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  minHeight: 52, marginTop: 12, borderRadius: 4, border: `1px solid ${color}88`,
  color, fontSize: 14, letterSpacing: 2, textDecoration: 'none',
});

export default function LearnView({ learn }) {
  const wrap = { padding: '16px 16px 24px', fontSize: 14, lineHeight: 1.6, color: ENTRY.body };
  const lesson = learn.lessons.find(l => l.id === learn.current);
  const last = learn.results[learn.results.length - 1];

  if (!lesson) {
    return <div style={wrap}>{learn.track}: all {learn.lessons.length} lessons done.</div>;
  }

  return (
    <div style={wrap}>
      <div style={{ color: ENTRY.meta, fontSize: 12, letterSpacing: 1 }}>
        {learn.track} · lesson {lesson.n} of {learn.lessons.length}
      </div>
      <div style={{ color: ENTRY.title, fontSize: 17, marginTop: 6 }}>{lesson.title}</div>

      {learn.tries > 0 && (
        <div style={{ color: S.accent, marginTop: 12 }}>
          Same part again.{last?.weak.length > 0 && ` Watch for: ${last.weak.join(', ')}.`}
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        {lesson.chapters.map((c, i) => <div key={i}>• {c}</div>)}
      </div>
      <div style={{ color: ENTRY.meta, marginTop: 12 }}>
        Watch {lesson.startLabel} to {lesson.endLabel}, {lesson.minutes} minutes
      </div>

      <a href={lesson.url} target="_blank" rel="noopener noreferrer" style={button(S.accent)}>OPEN VIDEO</a>
      <a href={QUIZ_URL} style={button(S.success)}>START QUIZ</a>

      {last && (
        <div style={{ color: ENTRY.meta, fontSize: 12, marginTop: 20 }}>
          Last quiz: {last.score} of 5, {last.date}
        </div>
      )}
    </div>
  );
}
