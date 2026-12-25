import { useState, useMemo } from 'react';
import FilterBar from './FilterBar';
import EntryCard from './EntryCard';
import { S } from '../styles';

const STATUS_ORD = { Open: 0, 'In Progress': 1, Done: 2, Archived: 3 };

const SORT_FNS = {
  date:     (a, b) => new Date(a.updatedAt) - new Date(b.updatedAt),
  status:   (a, b) => STATUS_ORD[a.status]  - STATUS_ORD[b.status],
};

const SORT_KEYS = ['date', 'status'];

const emptyFilters = () => ({
  type: new Set(), status: new Set(['Open', 'In Progress']),
});

export default function ListView({ nb, onSelect }) {
  const [search,  setSearch]  = useState('');
  const [sortKey, setSortKey] = useState('date');
  const [sortDir, setSortDir] = useState(-1); // -1 = desc, 1 = asc
  const [filters, setFilters] = useState(emptyFilters);
  const [open,    setOpen]    = useState(false);   // filter panel
  const active = Object.values(filters).reduce((n, s) => n + s.size, 0);

  function toggleFilter(key, val) {
    setFilters(prev => {
      const next = { ...prev, [key]: new Set(prev[key]) };
      if (next[key].has(val)) next[key].delete(val);
      else next[key].add(val);
      return next;
    });
  }

  function resetFilters() { setFilters(emptyFilters()); }

  function handleSort(key) {
    if (key === sortKey) setSortDir(d => d * -1);
    else { setSortKey(key); setSortDir(-1); }
  }

  const filtered = useMemo(() => {
    let list = nb.entries;
    const q = search.toLowerCase().trim();
    if (q) {
      list = list.filter(e =>
        e.title.toLowerCase().includes(q) ||
        e.body.toLowerCase().includes(q) ||
        e.tags.some(t => t.toLowerCase().includes(q))
      );
    }
    if (filters.type.size)     list = list.filter(e => filters.type.has(e.type));
    if (filters.status.size)   list = list.filter(e => filters.status.has(e.status));
    return [...list].sort((a, b) => SORT_FNS[sortKey](a, b) * sortDir);
  }, [nb.entries, search, filters, sortKey, sortDir]);

  return (
    <div>
      <div style={{ position: 'sticky', top: 0, zIndex: 5, background: S.bg }}>
        <div style={{ display: 'flex', gap: 8, padding: '10px 16px' }}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="search..."
            aria-label="Search entries"
            style={searchInput}
          />
          <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="filters" style={filterBtn(open)}>
            FILTER · {active}
          </button>
        </div>

        {/* Closed by default: this block is sticky, so open rows take list space. */}
        {open && (
          <FilterBar
            filters={filters} onToggle={toggleFilter} onReset={resetFilters}
            sortKeys={SORT_KEYS} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}
          />
        )}

        <div style={{ padding: '0 16px 6px', fontSize: 11, color: S.muted, letterSpacing: 0.5, borderBottom: `1px solid ${S.border}` }}>
          {filtered.length} / {nb.entries.length}
        </div>
      </div>

      {filtered.length === 0 && (
        <div style={{ padding: '24px 16px', fontSize: 12, color: S.muted, textAlign: 'center' }}>
          No entries match.
        </div>
      )}

      {filtered.map(e => <EntryCard key={e.id} entry={e} onSelect={onSelect} />)}
    </div>
  );
}

const filterBtn = on => ({
  minHeight: 44, padding: '0 12px', flexShrink: 0, whiteSpace: 'nowrap', cursor: 'pointer',
  background: S.surface2, border: `1px solid ${on ? S.accent : S.border}`, borderRadius: 6,
  color: on ? S.accent : S.muted, fontFamily: S.font, fontSize: 12, letterSpacing: 0.5,
});

const searchInput = {
  flex: 1, minWidth: 0, minHeight: 44, background: S.surface2, border: `1px solid ${S.border}`,
  color: S.text, fontFamily: S.font, fontSize: 16,
  padding: '8px 12px', borderRadius: 6,
};
