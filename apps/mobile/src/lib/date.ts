/*
 * Date helpers used across the journey shell. Kept in local time so the
 * day boundary matches the player's wall clock — UTC would roll over at
 * different real-world times depending on timezone.
 *
 * Dev day-offset: Settings exposes an "advance one day" affordance for
 * testing the daily-rotation flow without waiting on the wall clock. The
 * offset is integer days, persisted to MMKV under `dev.dayOffset`, and
 * applied transparently by `todayIso()`. Real users should never have
 * a non-zero offset.
 */

import { MMKV } from 'react-native-mmkv';

const devStorage = new MMKV({ id: 'dev' });
const DAY_OFFSET_KEY = 'dev.dayOffset';

export function getDayOffset(): number {
  const raw = devStorage.getNumber(DAY_OFFSET_KEY);
  return Number.isFinite(raw) && raw != null ? raw : 0;
}

export function setDayOffset(days: number): void {
  if (!Number.isFinite(days)) return;
  devStorage.set(DAY_OFFSET_KEY, days);
}

export function clearDayOffset(): void {
  devStorage.delete(DAY_OFFSET_KEY);
}

export function todayIso(d: Date = new Date()): string {
  const offset = getDayOffset();
  const shifted = offset === 0 ? d : new Date(d.getTime() + offset * 86_400_000);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const day = String(shifted.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function timeOfDayGreeting(d: Date = new Date()): string {
  const h = d.getHours();
  if (h < 12) return 'Good morning.';
  if (h < 18) return 'Good afternoon.';
  return 'Good evening.';
}

export interface MonthGridCell {
  /** 1-based day of month; null for outside-month padding cells. */
  day: number | null;
  /** YYYY-MM-DD; null for padding cells. */
  iso: string | null;
  isToday: boolean;
  isFuture: boolean;
}

/**
 * Build a 7-column month grid for the month containing `iso`. Pads
 * leading days with null cells so the 1st lands on the right weekday, and
 * pads the trailing days so the last week is complete — without trailing
 * pads, layouts that flow horizontally (flexWrap) collapse the last
 * partial row, misaligning its dates with the weekday columns above.
 */
export function buildMonthGrid(iso: string): MonthGridCell[] {
  const cur = new Date(`${iso}T00:00:00`);
  const year = cur.getFullYear();
  const month = cur.getMonth();
  const todayDate = cur.getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < firstDay; i++) {
    cells.push({ day: null, iso: null, isToday: false, isFuture: false });
  }
  for (let d = 1; d <= lastDate; d++) {
    const cellIso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({
      day: d,
      iso: cellIso,
      isToday: d === todayDate,
      isFuture: d > todayDate,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, iso: null, isToday: false, isFuture: false });
  }
  return cells;
}
