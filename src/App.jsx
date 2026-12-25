import { useState, useEffect, useRef } from 'react';
import { useNotebook } from './hooks/useNotebook';
import { useReading } from './hooks/useReading';
import ListView from './components/ListView';
import DetailView from './components/DetailView';
import EditView from './components/EditView';
import SettingsView from './components/SettingsView';
import ReadingView from './components/ReadingView';
import BriefView from './components/BriefView';
import { useBrief } from './hooks/useBrief';
import LearnView from './components/LearnView';
import { useLearn } from './hooks/useLearn';
import BallisticView from './components/BallisticView';
import { useBallistic } from './hooks/useBallistic';
import { todayStep, localDay } from './ballistic/logic';
import { S } from './styles';

export default function App() {
  const nb = useNotebook();
  const rd = useReading();
  const br = useBrief();
  const ln = useLearn();
  const bl = useBallistic();
  const [view, setView]         = useState('list');
  const [selectedId, setSelectedId] = useState(null);
  const [addOpen, setAddOpen]   = useState(false);   // reading-tab add form

  useEffect(() => { nb.load(); rd.load(); br.load(); }, []);

  // True while an open form (add, edit, add a book) holds text that is not in the
  // list yet. Every way out of a form asks first, because leaving unmounts it.
  const draft = useRef(false);
  const setDraft = dirty => { draft.current = dirty; };
  function leaveForm() {
    if (draft.current && !confirm('Discard what you typed?')) return false;
    draft.current = false;
    return true;
  }

  // Closing or reloading the page also loses list changes not yet saved to GitHub.
  useEffect(() => {
    const onLeave = e => { if (draft.current || nb.dirty || rd.dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [nb.dirty, rd.dirty]);

  // Measure the window and keep measuring. 100dvh alone lands at 812 on first
  // paint in this fullscreen web app and never catches up to the real 874, which
  // is the bar-not-at-the-bottom report. innerHeight is right once the window
  // settles, so track it.
  //
  // THIS IS NOT THE CHANGE THAT BROKE SCROLLING. That was position:fixed on the
  // root, and it is gone -- the root stays static here. Every previous attempt
  // at a measured height carried position:fixed with it, so the two were never
  // separated until now. Keep them separate.
  // NO JS SIZING. Measured directly with the window at 874 while a stale
  // --app-h held 812: 100vh, 100dvh, 100svh, 100lvh, height:100% and a fixed
  // inset:0 element ALL resolved to 874 immediately. The CSS units track the
  // live viewport; a JS snapshot only tracks it if some event fires, and neither
  // resize nor a ResizeObserver fired for that change. So the variable could
  // only ever be the stale one. It is gone -- see the root element below.
  //
  // Instead, record the geometry AT LANDING so the next report is decisive.
  // Reading it from Settings is useless on its own: navigating there forces a
  // re-layout that would repair the very thing being measured.
  // THE SHORTFALL IS ARITHMETIC, SO TREAT IT AS ARITHMETIC.
  //
  // Every config theory has now been falsified on the device: manifest
  // standalone, no manifest, manifest fullscreen, and service worker removed
  // all report innerHeight 812 against screen.height 874. What has never
  // changed is the geometry itself, and it is peculiar in a specific way:
  //
  //   screenY 0        -- the window STARTS at the very top of the screen
  //   innerHeight 812  -- but reports itself 62 shorter than the screen
  //   62 = the TOP inset exactly
  //
  // That is the known black-translucent quirk: the web view really does cover
  // the screen, and iOS still subtracts the status bar height from the height
  // it reports. The pixels are there; the viewport under-reports them. So the
  // root is told to be taller than the viewport by exactly the amount the
  // viewport is under-reporting.
  //
  // This is NOT the stale-snapshot mistake from earlier. That JS tried to
  // replace the height. This only computes the DIFFERENCE between two numbers
  // both visible in the panel, and the fallback is 0px -- which is exactly
  // today's behaviour. If the difference is wrong, nothing gets worse.
  useEffect(() => {
    const el = document.documentElement;
    const setExtra = () => {
      const extra = Math.max(0, window.screen.height - window.innerHeight);
      el.style.setProperty('--vh-extra', `${extra}px`);
    };
    setExtra();
    const ro = new ResizeObserver(setExtra);
    ro.observe(el);
    const timers = [0, 100, 400, 1200].map(ms => setTimeout(setExtra, ms));
    window.addEventListener('resize', setExtra);
    window.addEventListener('orientationchange', setExtra);
    window.addEventListener('pageshow', setExtra);
    return () => {
      ro.disconnect();
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', setExtra);
      window.removeEventListener('orientationchange', setExtra);
      window.removeEventListener('pageshow', setExtra);
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const root = document.querySelector('#root > div');
      window.__landing = {
        innerH: window.innerHeight,
        screenH: window.screen.height,
        rootH: root ? Math.round(root.getBoundingClientRect().height) : 0,
        screenY: window.screenY,
      };
    }, 700);

    // Read the manifest the app is actually serving, and count launches. The
    // window measured 874 on the first launch after a fullscreen install and
    // 812 on a later one with no code change between, so the open question is
    // whether the window shrinks on a LATER launch. A launch count next to the
    // height answers that from a single screenshot.
    const link = document.querySelector('link[rel=manifest]');
    if (link) {
      fetch(link.href)
        .then(r => r.json())
        .then(m => { window.__manifestDisplay = m.display || '(none)'; })
        .catch(() => { window.__manifestDisplay = 'fetch failed'; });
    } else {
      window.__manifestDisplay = 'no manifest linked';
    }
    try {
      const n = (Number(localStorage.getItem('nb_launches')) || 0) + 1;
      localStorage.setItem('nb_launches', String(n));
      window.__launchCount = n;
    } catch { window.__launchCount = 'n/a'; }

    return () => clearTimeout(t);
  }, []);

  // Lock the shell to a height measured in JS rather than trusting a CSS
  // viewport unit. On an iOS home-screen app, 100dvh -- and position:fixed with
  // inset:0 -- can still resolve against a viewport that excludes the bottom
  // safe area on first paint, which leaves a strip of background below the nav.
  // window.innerHeight is the LAYOUT viewport, so it is the full screen and does
  // NOT shrink when the keyboard opens (visualViewport does, which would squash
  // the whole app). Re-measured on every event that can change it.
  // No JS sizing. Two attempts at measuring the viewport made things worse: a
  // measured height produced a main that could come up unscrollable on first
  // paint, and deciding the header's top padding from innerHeight vs
  // screen.height put the header back under the Dynamic Island. inset:0 fills
  // whatever web view iOS hands the app, and the safe-area insets place the
  // controls inside it. See the note on the root element below.

  // The Brief tab reloads on every visit, so a phone that kept the app open
  // overnight still shows the new day's brief.
  // Learn does too, and also when the app comes back to the front: a quiz runs in
  // another app, so its result is new at exactly that moment.
  function nav(v, id = null) {
    if (!leaveForm()) return;
    setView(v); setSelectedId(id);
    if (v === 'brief') br.load();
    if (v === 'learn') ln.load();
    if (v === 'ballistic') bl.load();
  }

  useEffect(() => {
    if (view !== 'ballistic') return;
    const onShow = () => { if (document.visibilityState === 'visible') bl.load(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [view, bl.load]);

  useEffect(() => {
    if (view !== 'learn') return;
    const onShow = () => { if (document.visibilityState === 'visible') ln.load(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [view, ln.load]);

  const selected = selectedId ? nb.entries.find(e => e.id === selectedId) : null;

  // ── Header ──────────────────────────────────────────────────────────────────
  const inEntry = view === 'detail' || view === 'edit' || view === 'add';

  function headerLeft() {
    if (inEntry) {
      const backV  = view === 'edit' ? 'detail' : 'list';
      const backId = view === 'edit' ? selectedId : null;
      return <button onClick={() => nav(backV, backId)} aria-label="Back" style={backBtn}>←</button>;
    }
    if (view === 'list')    return <span style={countText}>{nb.entries.length} entries</span>;
    if (view === 'reading') return <span style={countText}>{rd.books.length} books</span>;
    if (view === 'brief' && br.brief) return <span style={countText}>{br.brief.date}</span>;
    if (view === 'ballistic' && bl.log) return <span style={countText}>{todayStep(bl.log.results, localDay(new Date()))}/3</span>;
    return null;
  }

  // The header is three columns: the item count on the left, the title centred,
  // and the + that adds to the CURRENT list on the right. That + replaces the
  // old bottom "+ ADD" tab, so the nav is three tabs.
  const viewTitle =
    view === 'add'      ? 'ADD ENTRY' :
    view === 'edit'     ? 'EDIT'      :
    view === 'settings' ? 'SETTINGS'  :
    view === 'reading'  ? 'READING'   :
    view === 'brief'    ? 'BRIEF'     :
    view === 'learn'    ? 'LEARN'     :
    view === 'ballistic' ? 'BALLISTIC' : 'TO DO';

  const viewError =
    view === 'reading' ? rd.error :
    view === 'brief'   ? br.error :
    view === 'learn'   ? ln.error :
    view === 'ballistic' ? bl.error : nb.error;

  function headerCenter() {
    return <span style={titleText}>{viewTitle}</span>;
  }

  function headerRight() {
    if (view === 'list' || view === 'reading') {
      const reading = view === 'reading';
      const dirty   = reading ? rd.dirty   : nb.dirty;
      const loading = reading ? rd.loading : nb.loading;
      const onSave  = reading
        ? () => rd.save(rd.books, rd.schedule, rd.sha)
        : () => nb.save(nb.entries, nb.sha);
      const onPlus  = reading ? () => { if (leaveForm()) setAddOpen(v => !v); } : () => nav('add');
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {dirty && (
            <button
              onClick={onSave}
              disabled={loading}
              style={{ ...ghostBtn, color: S.success, borderColor: S.success + '88' }}
            >
              {loading ? '···' : 'SAVE'}
            </button>
          )}
          <button onClick={onPlus} aria-label={`Add to ${viewTitle}`} style={plusBtn(reading && addOpen)}>+</button>
        </div>
      );
    }
    if (view === 'detail' && selected) {
      return (
        <button
          onClick={() => {
            if (confirm('Delete this entry?')) { nb.deleteEntry(selected.id); nav('list'); }
          }}
          style={{ ...ghostBtn, color: S.danger, borderColor: S.danger + '66' }}
        >
          DELETE
        </button>
      );
    }
    return null;
  }

  // NOT position:fixed. A fixed root wrapping a scrollable child is the iOS
  // combination that leaves the list unscrollable until something forces a
  // repaint -- switching tabs and back was the workaround, and the bug came back
  // the moment the service worker started serving the app faster. The original
  // app used height:100dvh here and never had a scroll complaint. 100dvh and
  // inset:0 resolve to the same 812 on this device, so nothing is lost.
  //
  // THE BOTTOM GAP IS NOT A CSS PROBLEM AND NEVER WAS. Measured: screenY 0,
  // innerHeight 812, screen.height 874. The app starts at the very top and its
  // WINDOW ends 62pt above the screen bottom, so no styling inside it can reach
  // that strip. The manifest's display:standalone is the only lever, and Ted has
  // declined display:fullscreen because it hides the status bar. Do not chase
  // this with layout changes again.
  return (
    <div style={{ height: 'calc(100dvh + var(--vh-extra, 0px))', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: S.bg, fontFamily: S.font, color: S.text }}>
      {/* Header */}
      <header style={headerStyle}>
        <div style={sideCol('flex-start')}>{headerLeft()}</div>
        {headerCenter()}
        <div style={sideCol('flex-end')}>{headerRight()}</div>
      </header>

      {/* Error banner */}
      {viewError && (
        <div style={{ background: '#2a1515', color: S.danger, padding: '8px 16px', fontSize: 12, borderBottom: `1px solid ${S.danger}33` }}>
          {viewError}
        </div>
      )}

      {/* Content */}
      {/* overflowY is 'scroll', not 'auto', on purpose. With 'auto' the app is
          not a scroll container on first paint -- it renders LOADING with no
          overflow -- and iOS does not always re-evaluate that once the entries
          arrive, so the list came up unscrollable until a tab switch forced a
          re-layout. 'scroll' makes it a scroll container from the first frame. */}
      <main style={{ flex: 1, overflowY: 'scroll', WebkitOverflowScrolling: 'touch', minHeight: 0 }}>
        {view === 'brief' && br.brief && <BriefView brief={br.brief} />}
        {view === 'brief' && !br.brief && !br.error && (
          <div style={{ textAlign: 'center', padding: 48, color: S.muted, fontSize: 12, lineHeight: 2 }}>
            {br.loading ? 'LOADING···' : 'No brief yet.'}
          </div>
        )}

        {view === 'learn' && ln.learn && <LearnView learn={ln.learn} />}
        {view === 'ballistic' && <BallisticView bl={bl} books={rd.books} />}
        {view === 'learn' && !ln.learn && !ln.error && (
          <div style={{ textAlign: 'center', padding: 48, color: S.muted, fontSize: 12, lineHeight: 2 }}>
            {ln.loading ? 'LOADING···' : 'Add a GitHub PAT in Settings, then reload.'}
          </div>
        )}

        {!['reading', 'brief', 'learn', 'ballistic'].includes(view) && nb.loading && !nb.entries.length && (
          <div style={{ textAlign: 'center', padding: 48, color: S.muted, fontSize: 12, letterSpacing: 2 }}>
            LOADING···
          </div>
        )}

        {!['reading', 'brief', 'learn', 'ballistic'].includes(view) && !nb.loading && !nb.entries.length && !nb.error && (
          <div style={{ textAlign: 'center', padding: 48, color: S.muted, fontSize: 12, lineHeight: 2 }}>
            <div>No entries.</div>
            <div>Add a GitHub PAT in Settings, then reload.</div>
          </div>
        )}

        {view === 'reading' && rd.loading && !rd.books.length && (
          <div style={{ textAlign: 'center', padding: 48, color: S.muted, fontSize: 12, letterSpacing: 2 }}>
            LOADING···
          </div>
        )}

        {view === 'reading' && !rd.loading && !rd.books.length && !rd.error && !addOpen && (
          <div style={{ textAlign: 'center', padding: 48, color: S.muted, fontSize: 12, lineHeight: 2 }}>
            <div>No books.</div>
            <div>Add a GitHub PAT in Settings, then reload.</div>
          </div>
        )}

        {/* addOpen is in the condition on purpose: the + must still open the form
            when the list is empty, or it is a control that does nothing. */}
        {view === 'reading' && (rd.books.length > 0 || addOpen) && (
          <ReadingView rd={rd} addOpen={addOpen} onDraft={setDraft} onCloseAdd={() => { if (leaveForm()) setAddOpen(false); }} />
        )}

        {view === 'list' && nb.entries.length > 0 && (
          <ListView nb={nb} onSelect={id => nav('detail', id)} />
        )}
        {view === 'detail' && selected && (
          <DetailView entry={selected} onEdit={() => nav('edit', selectedId)} />
        )}
        {(view === 'edit' || view === 'add') && (
          <EditView
            entry={view === 'edit' ? selected : null}
            onDraft={setDraft}
            onSave={entry => {
              setDraft(false);
              if (view === 'add') { nb.addEntry(entry); nav('list'); }
              else { nb.updateEntry(entry); nav('detail', entry.id); }
            }}
            onCancel={() => nav(view === 'edit' ? 'detail' : 'list', view === 'edit' ? selectedId : null)}
          />
        )}
        {view === 'settings' && <SettingsView nb={nb} />}
      </main>

      {/* Bottom nav */}
      <nav style={navStyle}>
        <button onClick={() => nav('list')}     aria-label="To do"    title="To do"    style={navBtn(['list','detail','edit','add'].includes(view))}><CheckboxIcon /></button>
        <button onClick={() => nav('brief')}    aria-label="Brief"    title="Brief"    style={navBtn(view === 'brief')}><SunIcon /></button>
        <button onClick={() => nav('reading')}  aria-label="Reading"  title="Reading"  style={navBtn(view === 'reading')}><GlassesIcon /></button>
        <button onClick={() => nav('learn')}    aria-label="Learn"    title="Learn"    style={navBtn(view === 'learn')}><CapIcon /></button>
        <button onClick={() => nav('ballistic')} aria-label="Ballistic" title="Ballistic" style={navBtn(view === 'ballistic')}><StopwatchIcon /></button>
        <button onClick={() => nav('settings')} aria-label="Settings" title="Settings" style={navBtn(view === 'settings')}><GearIcon /></button>
      </nav>
    </div>
  );
}

// ── Shared styles ─────────────────────────────────────────────────────────────

// index.html sets viewport-fit=cover and a black-translucent status bar, so the
// page draws UNDER the Dynamic Island. Without the top inset the header sits in
// the island's reserved strip: it looks clipped AND the OS swallows taps on the
// back arrow and SAVE, which is why they only worked in landscape (where the
// top inset collapses and the island moves to the side edge). The side insets
// keep those same controls clear of the island once the phone IS rotated.
const headerStyle = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  background: S.surface, borderBottom: `1px solid ${S.border}`,
  // The top pad is EXACTLY the safe-area inset -- 62pt here -- with no extra on
  // top of it. That inset is already Apple's clearance for the Dynamic Island
  // (which ends around 48pt), so the 12px that used to be added to it was pure
  // margin on top of a margin. Do not go BELOW the inset: it is the guaranteed
  // number, and shaving it is what put the title under the island before.
  paddingTop: 'env(safe-area-inset-top)',
  paddingBottom: 8,
  paddingLeft: 'max(16px, env(safe-area-inset-left))',
  paddingRight: 'max(16px, env(safe-area-inset-right))',
  minHeight: 'calc(44px + env(safe-area-inset-top))',
  flexShrink: 0,
};

const navStyle = {
  display: 'flex', justifyContent: 'space-around', alignItems: 'center',
  // The bottom inset is BACK, and this is the coupled change the previous
  // comment here promised. Under display:standalone the window ended 62pt above
  // the screen bottom, so the app never reached the home indicator and this
  // padding was waste. Under display:fullscreen the app owns the whole screen,
  // so the home indicator sits over the nav and the inset is required again.
  // The 34pt bottom inset is Apple's conservative allowance; the home indicator
  // itself only occupies the bottom ~21pt. Taking 12 off it still clears the
  // indicator and gives the list 12pt more. The max() floor keeps this sane on a
  // device with no inset at all, where the subtraction would go negative.
  paddingTop: 2, paddingBottom: 'max(6px, calc(env(safe-area-inset-bottom) - 12px))',
  // In landscape the island takes a side edge, so keep the end tabs clear of it.
  paddingLeft: 'max(0px, env(safe-area-inset-left))',
  paddingRight: 'max(0px, env(safe-area-inset-right))',
  background: S.surface, borderTop: `1px solid ${S.border}`,
  flexShrink: 0,
};

// `color` is the whole point: the icons paint with currentColor, so the active
// tab still turns blue with no per-icon colour anywhere. The font properties
// that used to size the label are gone -- there is no text left to style.
const navBtn = active => ({
  background: 'none', border: 'none',
  color: active ? S.accent : S.muted,
  cursor: 'pointer',
  padding: '0 12px', minHeight: 44,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
});

// ── Nav icons ────────────────────────────────────────────────────────────────
// Drawn inline rather than pulled from an icon package or typed as emoji. An
// emoji carries its own fixed colours, so it could not follow the active tab;
// a package would be a dependency for three shapes. 24px sits inside the 44pt
// touch target, so the nav keeps its height.
const iconProps = {
  width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 1.9,
  strokeLinecap: 'round', strokeLinejoin: 'round',
  'aria-hidden': true,
};

const CheckboxIcon = () => (
  <svg {...iconProps}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" />
    <path d="M7.8 12.3l2.9 2.9 5.5-6" />
  </svg>
);

// Two lenses, a bridge between them, and a temple rising from each outer edge.
// Each temple starts exactly on its lens's outermost point, so the joint reads
// as one piece.
const GlassesIcon = () => (
  <svg {...iconProps}>
    <circle cx="6.8" cy="14.6" r="4.4" />
    <circle cx="17.2" cy="14.6" r="4.4" />
    <path d="M11.2 14.2c.5-1 1.6-1 2.1 0" />
    <path d="M2.4 14.6V10.4a3.4 3.4 0 0 1 3.4-3.4" />
    <path d="M21.6 14.6V10.4a3.4 3.4 0 0 0-3.4-3.4" />
  </svg>
);

// A small sun on a horizon line: the morning brief.
const SunIcon = () => (
  <svg {...iconProps}>
    <path d="M7 16a5 5 0 0 1 10 0" />
    <path d="M3 19.5h18" />
    <path d="M12 5.5v2.5M5.6 8.6l1.8 1.8M18.4 8.6l-1.8 1.8" />
  </svg>
);

// A graduation cap: the board, the band under it, and the tassel.
const CapIcon = () => (
  <svg {...iconProps}>
    <path d="M12 5L2.5 9.5 12 14l9.5-4.5z" />
    <path d="M6.5 11.6v4.2c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7v-4.2" />
    <path d="M21.5 9.5v5.5" />
  </svg>
);

// A dial, a crown on top, and one hand: the Ballistic tab times reading.
const StopwatchIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M10 2.5h4" />
    <path d="M12 2.5V6" />
    <path d="M12 13.5l3-3" />
    <path d="M18.5 6.5l1.5-1.5" />
  </svg>
);

// A ring, a hub, and eight teeth. The teeth are generated from their angles
// rather than written out, so the spacing is exact and one cannot drift.
const GearIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="3.1" />
    <circle cx="12" cy="12" r="6.5" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
      const a = (deg * Math.PI) / 180;
      return (
        <line
          key={deg}
          x1={12 + 6.3 * Math.cos(a)} y1={12 + 6.3 * Math.sin(a)}
          x2={12 + 9.2 * Math.cos(a)} y2={12 + 9.2 * Math.sin(a)}
          strokeWidth="2.4"
        />
      );
    })}
  </svg>
);

// Equal-width side columns are what actually centre the title: the middle block
// is auto-width, so it only sits centred if both sides claim the same space.
// minWidth:0 lets a long right-hand side shrink instead of pushing the title off.
const sideCol = justify => ({
  flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: justify,
});

// The header's three text roles. Sizes here are free: every header control has
// a 44pt minimum touch target, and that target -- not the type -- sets the
// header's height, so type can grow without the bar growing.
const titleText = { fontSize: 17, letterSpacing: 2, color: S.text, whiteSpace: 'nowrap' };
const countText = { fontSize: 14, color: S.muted, whiteSpace: 'nowrap' };

const plusBtn = on => ({
  background: 'none', border: 'none', cursor: 'pointer',
  color: on ? S.accent : S.muted, fontFamily: S.font, fontSize: 28, lineHeight: 1,
  minWidth: 44, minHeight: 44, padding: 0,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
});

// 44pt is Apple's minimum touch target. These were 26x22 and 24 tall.
// The COLOUR is read off titleText so the arrow always matches the header
// title. The SIZE is deliberately its own number -- at the title's 17px the
// arrow glyph reads far smaller than the capitals beside it, because the glyph
// occupies a fraction of its em box that a capital letter does not.
// lineHeight 1 keeps the 35px glyph's line box from pushing the button past
// its 44pt floor, which is what sets the header's height.
const backBtn = {
  background: 'none', border: 'none', color: titleText.color,
  fontFamily: S.font, fontSize: 35, fontWeight: 700, lineHeight: 1,
  cursor: 'pointer', padding: 0,
  minWidth: 44, minHeight: 44,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
};

const ghostBtn = {
  background: 'none', border: '1px solid',
  fontFamily: S.font, fontSize: 12, letterSpacing: 1, cursor: 'pointer',
  padding: '0 14px', borderRadius: 4, minHeight: 44,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
};
