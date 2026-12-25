import { useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { foldName } from '../lib/foldName.ts';

interface ViewerFilterProps {
  copy: CopyBundle;
  value: string;
  names: string[];
  matchCount: number;
  onChange: (value: string) => void;
}

export function ViewerFilter({ copy, value, names, matchCount, onChange }: ViewerFilterProps) {
  const [focused, setFocused] = useState(false);
  const folded = foldName(value);
  const filterOn = folded.length > 0;
  const suggestions = names.filter((name) => !folded || foldName(name).includes(folded));
  const showSuggestions = (focused || value.length > 0) && suggestions.length > 0 && !(suggestions.length === 1 && suggestions[0] === value);

  return (
    <div data-viewer-filter="1" style={{ marginBottom: 12 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(10, 31, 86, 0.8)',
          border: filterOn ? '1.5px solid #FF9B1A' : '1px solid rgba(247, 136, 18, 0.45)',
          borderRadius: 10,
          padding: '0 6px 0 10px',
          minHeight: 38,
        }}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#FF9B1A" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true" focusable="false" style={{ display: 'block', flexShrink: 0 }}>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5 21 21" />
        </svg>
        <input
          type="text"
          inputMode="search"
          data-viewer-filter-input="1"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setFocused(false), 150);
          }}
          placeholder={copy.filterPlayerPlaceholder}
          aria-label={copy.filterPlayer}
          autoComplete="off"
          style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#FFFFFF', fontSize: 14, fontWeight: 600, padding: '8px 0' }}
        />
        {value.length > 0 ? (
          <button
            type="button"
            data-viewer-filter-clear="1"
            onClick={() => onChange('')}
            aria-label={copy.filterClear}
            title={copy.filterClear}
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid rgba(247, 136, 18, 0.5)',
              background: 'rgba(247, 136, 18, 0.18)',
              color: '#FFFFFF',
              fontSize: 16,
              fontWeight: 900,
              cursor: 'pointer',
              flexShrink: 0,
              padding: 0,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        ) : null}
      </div>
      {showSuggestions ? (
        <div data-viewer-filter-suggestions="1" style={{ display: 'flex', gap: 6, overflowX: 'auto', padding: '6px 0 2px' }}>
          {suggestions.map((name) => (
            <button
              key={name}
              type="button"
              data-viewer-filter-suggestion={name}
              className={value === name ? 'pp-pill is-active' : 'pp-pill'}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onChange(name)}
              style={{ padding: '4px 10px', fontSize: 12, whiteSpace: 'nowrap', flexShrink: 0, minHeight: 28 }}
            >
              {name}
            </button>
          ))}
        </div>
      ) : null}
      {filterOn ? (
        <div data-viewer-filter-count="1" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, fontSize: 12, fontWeight: 800, color: '#D8F028' }}>
          <span>
            {(matchCount === 1 ? copy.filterOneMatch : `${matchCount}${copy.filterManyMatches}`) + copy.filterForPrefix + value.trim() + copy.filterQuoteEnd}
          </span>
          <button
            type="button"
            data-viewer-filter-reset="1"
            onClick={() => onChange('')}
            style={{ background: 'transparent', border: 'none', color: '#C9D8F5', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
          >
            {copy.filterClear}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function ViewerFilterEmpty({ copy, section, query }: { copy: CopyBundle; section: string; query: string }) {
  return (
    <div data-viewer-filter-empty={section} style={{ fontSize: 12.5, color: '#C9D8F5', fontStyle: 'italic', padding: '8px 4px' }}>
      {copy.filterEmptyPrefix + query.trim() + copy.filterQuoteEnd}
    </div>
  );
}
