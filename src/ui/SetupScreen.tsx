import { useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import type { AmericanoVariant, MexicanoOption } from '../engine/types.ts';
import { MAX_COURTS, MAX_TARGET, MIN_TARGET } from '../engine/types.ts';
import { validateLivestreamUrl } from '../lib/livestream.ts';
import {
  addGroupToDraft,
  assignDefaultGroups,
  clampTarget,
  removeDraftGroup,
  renameDraftGroup,
  setCourtCount,
} from '../state/draftOps.ts';
import { applyTemplate, TEMPLATES, type SetupDraft } from '../state/templates.ts';
import { PlayerBoard } from './PlayerBoard.tsx';

interface SetupScreenProps {
  copy: CopyBundle;
  locale: Locale;
  draft: SetupDraft;
  error: string;
  onChange: (draft: SetupDraft) => void;
  onStart: () => void;
  onDemo: () => void;
}

const MEXICANO_OPTIONS: Array<{ id: MexicanoOption; key: keyof CopyBundle }> = [
  { id: 'ranked', key: 'mexicanoRanked' },
  { id: 'random', key: 'mexicanoRandom' },
  { id: 'rematch_avoidance', key: 'mexicanoRematch' },
  { id: 'balanced', key: 'mexicanoBalanced' },
  { id: 'court_priority', key: 'mexicanoCourtPriority' },
  { id: 'super8', key: 'mexicanoSuper8' },
];

export function SetupScreen({ copy, locale, draft, error, onChange, onStart, onDemo }: SetupScreenProps) {
  const [newGroup, setNewGroup] = useState('');
  const americanoChoices: Array<{ id: AmericanoVariant; label: string }> = [
    { id: 'team', label: copy.teamAmericano },
    { id: 'individual', label: copy.individualAmericano },
    { id: 'mixed', label: copy.mixedAmericano },
  ];

  return (
    <div className="pp-stack">
      <section className="pp-card">
        <div className="pp-section-head">
          <h1 className="pp-title">{copy.setupTitle}</h1>
          <button type="button" className="pp-btn" data-demo-preset="1" onClick={onDemo}>
            {copy.demoPreset}
          </button>
        </div>
        <p className="pp-hint">{copy.demoPresetDetail}</p>
        <div className="pp-template-row">
          {TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              className="pp-btn-ghost"
              onClick={() => onChange(applyTemplate(template, locale, draft.eventDate))}
            >
              {copy.applyTemplate}: {locale === 'de' ? template.nameDe : template.namePt}
            </button>
          ))}
        </div>
        <label className="pp-field">
          <span>{copy.tournamentName}</span>
          <input
            className="pp-input"
            value={draft.title}
            maxLength={80}
            onChange={(event) => onChange({ ...draft, title: event.target.value })}
          />
        </label>
        <label className="pp-field">
          <span>{copy.eventDate}</span>
          <input
            className="pp-input"
            type="date"
            value={draft.eventDate}
            onChange={(event) => onChange({ ...draft, eventDate: event.target.value })}
          />
        </label>
      </section>

      <section className="pp-card">
        <h2 className="pp-section-title">{copy.formatLabel}</h2>
        <div className="pp-pills">
          {americanoChoices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className={draft.format === 'americano' && draft.americanoVariant === choice.id ? 'pp-pill is-active' : 'pp-pill'}
              onClick={() => onChange({ ...draft, format: 'americano', americanoVariant: choice.id })}
            >
              {choice.label}
            </button>
          ))}
          <button
            type="button"
            className={draft.format === 'mexicano' ? 'pp-pill is-active' : 'pp-pill'}
            onClick={() => onChange({ ...draft, format: 'mexicano' })}
          >
            {copy.mexicano}
          </button>
        </div>
        {draft.format === 'mexicano' ? (
          <div className="pp-pills">
            {MEXICANO_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={draft.mexicanoOption === option.id ? 'pp-pill is-active' : 'pp-pill'}
                onClick={() => onChange({ ...draft, mexicanoOption: option.id })}
              >
                {String(copy[option.key])}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <section className="pp-card">
        <h2 className="pp-section-title">{copy.scoreModeLabel}</h2>
        <div className="pp-pills">
          <button
            type="button"
            className={draft.scoreUnit === 'games' ? 'pp-pill is-active' : 'pp-pill'}
            onClick={() => onChange({ ...draft, scoreUnit: 'games' })}
          >
            {copy.games}
          </button>
          <button
            type="button"
            className={draft.scoreUnit === 'points' ? 'pp-pill is-active' : 'pp-pill'}
            onClick={() => onChange({ ...draft, scoreUnit: 'points' })}
          >
            {copy.points}
          </button>
        </div>
        <div className="pp-pills">
          <button
            type="button"
            className={draft.scoreMode === 'target' ? 'pp-pill is-active' : 'pp-pill'}
            onClick={() => onChange({ ...draft, scoreMode: 'target' })}
          >
            {copy.targetMode}
          </button>
          <button
            type="button"
            className={draft.scoreMode === 'total' ? 'pp-pill is-active' : 'pp-pill'}
            onClick={() => onChange({ ...draft, scoreMode: 'total' })}
          >
            {copy.totalMode}
          </button>
          <label className="pp-inline">
            <span>{copy.targetValue}</span>
            <input
              className="pp-input pp-input-small"
              type="number"
              min={MIN_TARGET}
              max={MAX_TARGET}
              value={draft.targetValue}
              aria-label={copy.targetValue}
              onChange={(event) => onChange({ ...draft, targetValue: clampTarget(Number(event.target.value)) })}
            />
          </label>
        </div>
      </section>

      <section className="pp-card">
        <h2 className="pp-section-title">{copy.groupsLabel}</h2>
        <p className="pp-hint">{draft.grouped ? copy.groupedHint : copy.openTournamentHint}</p>
        <label className="pp-check">
          <input
            type="checkbox"
            checked={draft.grouped}
            onChange={(event) => onChange(assignDefaultGroups({ ...draft, grouped: event.target.checked }))}
          />
          <span>{copy.groupsLabel}</span>
        </label>
        {draft.groups.map((group) => (
          <div key={group.id} className="pp-inline">
            <input
              className="pp-input"
              value={group.name}
              aria-label={`${copy.groupName}: ${group.name}`}
              maxLength={80}
              onChange={(event) => onChange(renameDraftGroup(draft, group.id, event.target.value))}
            />
            <button
              type="button"
              className="pp-icon-btn"
              aria-label={`${copy.removeGroup}: ${group.name}`}
              onClick={() => onChange(removeDraftGroup(draft, group.id))}
            >
              ×
            </button>
          </div>
        ))}
        <div className="pp-inline">
          <input
            className="pp-input"
            value={newGroup}
            placeholder={copy.newGroup}
            aria-label={copy.newGroup}
            maxLength={80}
            onChange={(event) => setNewGroup(event.target.value)}
          />
          <button
            type="button"
            className="pp-btn-ghost"
            onClick={() => {
              onChange(addGroupToDraft(draft, newGroup));
              setNewGroup('');
            }}
          >
            {copy.addGroup}
          </button>
        </div>
      </section>

      <section className="pp-card">
        <div className="pp-section-head">
          <h2 className="pp-section-title">
            {copy.courtsLabel} · {draft.courts.length}
          </h2>
          <div className="pp-inline">
            <button
              type="button"
              className="pp-icon-btn"
              aria-label={copy.removeCourt}
              onClick={() => onChange(setCourtCount(draft, draft.courts.length - 1))}
            >
              −
            </button>
            <button
              type="button"
              className="pp-icon-btn"
              aria-label={copy.addCourt}
              disabled={draft.courts.length >= MAX_COURTS}
              onClick={() => onChange(setCourtCount(draft, draft.courts.length + 1))}
            >
              +
            </button>
          </div>
        </div>
        {draft.courts.map((court, index) => {
          const invalid =
            court.livestreamUrl.trim().length > 0 && !validateLivestreamUrl(court.livestreamUrl).ok;
          return (
            <div key={court.number} className="pp-court-edit">
              <input
                className="pp-input"
                value={court.name}
                aria-label={`${copy.courtName} ${court.number}`}
                maxLength={80}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    courts: draft.courts.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, name: event.target.value } : item,
                    ),
                  })
                }
              />
              <input
                className={invalid ? 'pp-input is-invalid' : 'pp-input'}
                value={court.livestreamUrl}
                aria-label={`${copy.livestreamUrl} ${court.number}`}
                placeholder={copy.livestreamUrl}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    courts: draft.courts.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, livestreamUrl: event.target.value } : item,
                    ),
                  })
                }
              />
              {invalid ? <p className="pp-error">{copy.livestreamInvalid}</p> : null}
            </div>
          );
        })}
        <p className="pp-hint">{copy.livestreamHint}</p>
        {draft.grouped ? (
          <div>
            <h3 className="pp-group-title">{copy.courtPriority}</h3>
            <p className="pp-hint">{copy.courtPriorityHint}</p>
            {draft.groups.map((group) => (
              <label key={group.id} className="pp-field">
                <span>
                  {group.name} · {copy.courtPriority}
                </span>
                <select
                  className="pp-input"
                  value={draft.courtPriorities[group.id]?.[0] ?? ''}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    const next = { ...draft.courtPriorities };
                    if (!value) {
                      delete next[group.id];
                    } else {
                      next[group.id] = [value];
                    }
                    onChange({ ...draft, courtPriorities: next });
                  }}
                >
                  <option value="">{copy.courtPriority}</option>
                  {draft.courts.map((court) => (
                    <option key={court.number} value={court.number}>
                      {court.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ) : null}
      </section>

      <PlayerBoard copy={copy} draft={draft} onChange={onChange} />

      {error ? <p className="pp-error">{error}</p> : null}
      <button type="button" className="pp-btn pp-btn-wide" data-start-tournament="1" onClick={onStart}>
        {copy.startTournament}
      </button>
    </div>
  );
}
