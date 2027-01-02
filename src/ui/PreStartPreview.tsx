import { useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import { formatFlyerMultiDayDate, formatFlyerTime, formatShortScheduleDate } from '../lib/flyerGenerator.ts';
import { resolveGroupColors } from '../lib/groupColors.ts';
import { howWePlayRules } from '../lib/howWePlay.ts';
import type { LiveSyncStatus } from '../lib/liveSync.ts';
import { effectiveScheduleDays, isMultiDaySchedule } from '../lib/scheduleDays.ts';
import type { StoredTournament } from '../state/storage.ts';
import { GroupBadge } from './GroupBadge.tsx';
import { LiveSyncIndicator } from './LiveSyncIndicator.tsx';
import { SponsorBar } from './SponsorBar.tsx';

interface PreStartPreviewProps {
  copy: CopyBundle;
  locale: Locale;
  tournament: StoredTournament;
  liveSyncStatus?: LiveSyncStatus;
  shareHref?: string;
}

function scoringSummary(copy: CopyBundle, tournament: StoredTournament): string {
  const { config, courts } = tournament.engine;
  const unit = config.scoreUnit === 'points' ? copy.points : copy.gamesUnit;
  const score =
    (config.scoreMode === 'total' ? copy.totalPrefix : copy.untilPrefix) +
    config.targetValue +
    ' ' +
    unit +
    (config.scoreMode === 'target' ? copy.toWin : '');
  if (courts.length > 0) {
    const courtWord = courts.length === 1 ? copy.courtWord.toLowerCase() : copy.courtsWord.toLowerCase();
    return `${score} · ${courts.length} ${courtWord}`;
  }
  return score;
}

/**
 * Public read-only preview shown to spectators on /t/:slug before the organizer starts the tournament.
 * Displays pre-start metadata (title, date/time, format, active groups, registered players) without
 * empty rounds, standings, score inputs, or organizer controls.
 */
export function PreStartPreview({ copy, locale, tournament, liveSyncStatus = 'idle', shareHref }: PreStartPreviewProps) {
  const [copied, setCopied] = useState(false);
  const { engine } = tournament;
  const activePlayers = engine.players.filter((player) => player.active);
  const rules = howWePlayRules(copy, engine.config);
  const multiDay = isMultiDaySchedule(tournament.scheduleDays);
  const scheduleDays = multiDay
    ? effectiveScheduleDays(tournament.eventDate, tournament.startTime, tournament.endTime, tournament.scheduleDays)
    : [];
  const dateText = formatFlyerMultiDayDate(tournament.eventDate, tournament.scheduleDays, locale);
  const timeText = multiDay ? '' : formatFlyerTime(tournament.startTime, tournament.endTime, locale);
  const scoreText = scoringSummary(copy, tournament);
  const groupColors = resolveGroupColors(engine.groups);
  const knownGroupIds = new Set(engine.groups.map((group) => group.id));
  const ungroupedPlayers = activePlayers.filter((player) => !player.groupId || !knownGroupIds.has(player.groupId));

  return (
    <div className="pp-prestart" data-pre-start-preview="1">
      <div className="pp-status">
        <span className="pp-prestart-status-left">
          <span className="pp-prestart-dot" aria-hidden="true" />
          <span>{copy.preStartBadge}</span>
          <span className="pp-prestart-readonly">{' · ' + copy.readOnly}</span>
          <LiveSyncIndicator copy={copy} status={liveSyncStatus} />
        </span>
        {shareHref ? (
          <span className="pp-inline">
            <button
              type="button"
              className="pp-link-btn"
              data-pre-start-share="1"
              style={{ color: '#D8F028' }}
              onClick={() => {
                void navigator.clipboard?.writeText(shareHref);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2400);
              }}
            >
              {'🔗 ' + (copied ? copy.linkCopied : copy.shareLink)}
            </button>
          </span>
        ) : null}
      </div>

      <section className="pp-card pp-prestart-hero">
        <div className="pp-prestart-badge" data-pre-start-badge="1">
          {copy.preStartBadge}
        </div>
        <h2 className="pp-prestart-title">{tournament.title}</h2>
        <div className="pp-prestart-meta" data-pre-start-meta="1">
          {dateText ? (
            <span className="pp-prestart-chip" data-pre-start-date="1">
              <span className="pp-prestart-chip-label">{copy.flyerDateLabel}</span>
              <span>{dateText}</span>
            </span>
          ) : null}
          {timeText ? (
            <span className="pp-prestart-chip" data-pre-start-time="1">
              <span className="pp-prestart-chip-label">{copy.flyerTimeLabel}</span>
              <span>{timeText}</span>
            </span>
          ) : null}
          <span className="pp-prestart-chip" data-pre-start-format="1">
            <span className="pp-prestart-chip-label">{copy.flyerFormatLabel}</span>
            <span>{`${rules.title} · ${scoreText}`}</span>
          </span>
        </div>
        {multiDay && scheduleDays.length >= 2 ? (
          <div className="pp-multiday-schedule-card" data-pre-start-multiday="1">
            <div className="pp-prestart-chip-label" style={{ marginBottom: 6 }}>
              {copy.multiDayScheduleHeading}
            </div>
            <ul className="pp-multiday-schedule-list">
              {scheduleDays.map((day) => {
                const dayDate = formatShortScheduleDate(day.date, locale) || day.date;
                const dayTime = formatFlyerTime(day.startTime, day.endTime, locale) || day.startTime;
                return (
                  <li key={day.dayNumber} className="pp-multiday-schedule-item" data-pre-start-day={day.dayNumber}>
                    <span className="pp-multiday-day-pill">{copy.multiDayDayLabel.replace('{n}', String(day.dayNumber))}</span>
                    <span>{`${dayDate} · ${dayTime}`}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        <p className="pp-prestart-hint">{copy.preStartHint}</p>
      </section>

      <section className="pp-card pp-prestart-players" data-pre-start-players="1">
        <div className="pp-prestart-players-head">
          <h3 className="pp-section-title" style={{ margin: 0 }}>
            {copy.preStartPlayersTitle}
          </h3>
          <span className="pp-prestart-count">{activePlayers.length}</span>
        </div>

        {activePlayers.length === 0 ? (
          <p className="pp-muted" style={{ margin: 0 }}>
            {copy.preStartNoPlayers}
          </p>
        ) : engine.groups.length > 0 ? (
          <div className="pp-prestart-groups">
            {engine.groups.map((group) => {
              const members = activePlayers.filter((player) => player.groupId === group.id);
              return (
                <div key={group.id} className="pp-prestart-group" data-pre-start-group={group.id}>
                  <div className="pp-prestart-group-head">
                    <GroupBadge copy={copy} name={group.name} genderCategory={group.genderCategory} color={groupColors.get(group.id) ?? null} />
                    <span className="pp-prestart-group-count">{members.length}</span>
                  </div>
                  {members.length > 0 ? (
                    <ul className="pp-prestart-list">
                      {members.map((player) => (
                        <li key={player.id} className="pp-prestart-player">
                          {player.name}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="pp-muted" style={{ margin: 0, fontSize: 12 }}>
                      {copy.preStartNoPlayers}
                    </p>
                  )}
                </div>
              );
            })}
            {ungroupedPlayers.length > 0 ? (
              <div className="pp-prestart-group" data-pre-start-group="ungrouped">
                <div className="pp-prestart-group-head">
                  <span className="pp-prestart-ungrouped-title">{copy.gripoUngroupedLabel}</span>
                  <span className="pp-prestart-group-count">{ungroupedPlayers.length}</span>
                </div>
                <ul className="pp-prestart-list">
                  {ungroupedPlayers.map((player) => (
                    <li key={player.id} className="pp-prestart-player">
                      {player.name}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <ul className="pp-prestart-list">
            {activePlayers.map((player) => (
              <li key={player.id} className="pp-prestart-player">
                {player.name}
              </li>
            ))}
          </ul>
        )}
      </section>
      <SponsorBar copy={copy} sponsors={tournament.sponsors ?? []} />
    </div>
  );
}
