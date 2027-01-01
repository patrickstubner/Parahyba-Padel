import type { TournamentDay } from '../engine/types.ts';

export const MAX_TOURNAMENT_DAYS = 14;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{1,2}):(\d{2})$/;

/** Validates a calendar YYYY-MM-DD date string (rejecting impossible dates such as 2026-02-30). */
export function isValidIsoCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day, 12));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

/** Validates and normalizes an HH:MM 24-hour time string (00:00..23:59), returning '' on invalid input. */
export function normalizeScheduleTime(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = TIME_RE.exec(value.trim());
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return '';
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Returns the next calendar day (YYYY-MM-DD) after `isoDate`, or `isoDate` unchanged if invalid. */
export function nextCalendarDate(isoDate: string): string {
  if (!isValidIsoCalendarDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const next = new Date(Date.UTC(y!, m! - 1, d! + 1, 12));
  const ny = next.getUTCFullYear();
  const nm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(next.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

/**
 * Sanitizes an arbitrary input into a clean, chronologically ordered list of TournamentDay entries.
 * Invalid entries are skipped; entries are capped at MAX_TOURNAMENT_DAYS and numbered 1..N.
 */
export function sanitizeScheduleDays(raw: unknown): TournamentDay[] {
  if (!Array.isArray(raw)) return [];
  const valid: Array<{ date: string; startTime: string; endTime: string }> = [];
  for (const item of raw.slice(0, MAX_TOURNAMENT_DAYS)) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (!isValidIsoCalendarDate(rec.date)) continue;
    const startTime = normalizeScheduleTime(rec.startTime);
    if (!startTime) continue;
    const rawEnd = typeof rec.endTime === 'string' ? rec.endTime.trim() : '';
    const endTime = rawEnd ? normalizeScheduleTime(rawEnd) : '';
    if (rawEnd && !endTime) continue;
    valid.push({ date: rec.date.trim(), startTime, endTime });
  }
  valid.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  return valid.map((entry, idx) => ({
    dayNumber: idx + 1,
    date: entry.date,
    startTime: entry.startTime,
    endTime: entry.endTime,
  }));
}

/**
 * Strict validator for API boundaries (returns null when the array contains invalid items or
 * violates chronological/length rules; returns [] for undefined/null/empty).
 */
export function parseStrictScheduleDays(raw: unknown): TournamentDay[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_TOURNAMENT_DAYS) return null;
  const parsed: TournamentDay[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
    const rec = item as Record<string, unknown>;
    if (!isValidIsoCalendarDate(rec.date)) return null;
    const startTime = normalizeScheduleTime(rec.startTime);
    if (!startTime) return null;
    const rawEnd = rec.endTime === undefined || rec.endTime === null ? '' : typeof rec.endTime === 'string' ? rec.endTime.trim() : null;
    if (rawEnd === null) return null;
    const endTime = rawEnd ? normalizeScheduleTime(rawEnd) : '';
    if (rawEnd && !endTime) return null;
    parsed.push({
      dayNumber: i + 1,
      date: rec.date.trim(),
      startTime,
      endTime,
    });
  }
  parsed.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  return parsed.map((entry, idx) => ({ ...entry, dayNumber: idx + 1 }));
}

/**
 * Combines Setup Day 1 fields (`eventDate`, `startTime`, `endTime`) with extra Day 2+ entries
 * into a full multi-day schedule list. Returns `[]` when the tournament stays single-day.
 */
export function buildScheduleDaysFromDraft(
  eventDate: string,
  startTime: string,
  endTime: string,
  extraDays?: readonly TournamentDay[] | null,
): TournamentDay[] {
  const cleanExtras = sanitizeScheduleDays(extraDays);
  if (cleanExtras.length === 0) {
    return [];
  }
  const d1Date = isValidIsoCalendarDate(eventDate) ? eventDate.trim() : '';
  const d1Start = normalizeScheduleTime(startTime);
  const d1End = normalizeScheduleTime(endTime);
  if (!d1Date || !d1Start) {
    return [];
  }
  const combined = sanitizeScheduleDays([
    { date: d1Date, startTime: d1Start, endTime: d1End },
    ...cleanExtras.map((day) => ({ date: day.date, startTime: day.startTime, endTime: day.endTime })),
  ]);
  return combined.length >= 2 ? combined : [];
}

/**
 * Builds the authoritative schedule day list from Day 1 (`eventDate`, `startTime`, `endTime`) plus
 * an optional full multi-day list (`scheduleDays`, 2+ entries).
 * Single-day tournaments always yield a 1-element array (or [] if Day 1 has no valid date/time).
 */
export function effectiveScheduleDays(
  eventDate: string,
  startTime: string,
  endTime: string,
  scheduleDays?: readonly TournamentDay[] | null,
): TournamentDay[] {
  const cleanFull = sanitizeScheduleDays(scheduleDays);
  const d1Date = isValidIsoCalendarDate(eventDate) ? eventDate.trim() : '';
  const d1Start = normalizeScheduleTime(startTime);
  const d1End = normalizeScheduleTime(endTime);

  if (cleanFull.length >= 2) {
    // Keep Day 1 synced with (eventDate, startTime, endTime) when valid.
    if (d1Date && d1Start) {
      const rest = cleanFull.slice(1).map((day) => ({
        date: day.date,
        startTime: day.startTime,
        endTime: day.endTime,
      }));
      return sanitizeScheduleDays([{ date: d1Date, startTime: d1Start, endTime: d1End }, ...rest]);
    }
    return cleanFull;
  }

  if (d1Date && d1Start) {
    return [{ dayNumber: 1, date: d1Date, startTime: d1Start, endTime: d1End }];
  }
  return cleanFull;
}

/** True when a tournament schedule spans two or more days. */
export function isMultiDaySchedule(days?: readonly TournamentDay[] | null): boolean {
  return Array.isArray(days) && days.length >= 2;
}

/** Returns the last calendar date (YYYY-MM-DD) in a single- or multi-day schedule. */
export function lastScheduleDate(eventDate: string, scheduleDays?: readonly TournamentDay[] | null): string {
  const clean = sanitizeScheduleDays(scheduleDays);
  if (clean.length === 0) {
    return eventDate;
  }
  const latest = clean[clean.length - 1]!.date;
  if (isValidIsoCalendarDate(eventDate) && eventDate.trim() > latest) {
    return eventDate.trim();
  }
  return latest;
}

/** Serializes a multi-day schedule for D1 (`NULL` for single-day tournaments). */
export function serializeScheduleDaysForDb(days: readonly TournamentDay[]): string | null {
  const clean = sanitizeScheduleDays(days);
  if (clean.length < 2) return null;
  return JSON.stringify(clean);
}

/** Parses `tournaments.schedule_days` from D1; returns `[]` on NULL or invalid JSON. */
export function parseScheduleDaysFromDb(raw: string | null | undefined): TournamentDay[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    return sanitizeScheduleDays(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Validates extra days in Setup: every extra day needs a valid date >= previous day and a valid start time. */
export function hasInvalidScheduleDays(eventDate: string, extraDays?: readonly TournamentDay[] | null): boolean {
  if (!extraDays || extraDays.length === 0) return false;
  let prevDate = isValidIsoCalendarDate(eventDate) ? eventDate.trim() : '';
  for (const day of extraDays) {
    if (!isValidIsoCalendarDate(day.date)) return true;
    if (!normalizeScheduleTime(day.startTime)) return true;
    if (day.endTime.trim().length > 0 && !normalizeScheduleTime(day.endTime)) return true;
    if (prevDate && day.date.trim() < prevDate) return true;
    prevDate = day.date.trim();
  }
  return false;
}
