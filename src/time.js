// -----------------------------------------------------------------------------
// Date helpers for the Czech market. OTE publishes one price per quarter hour
// of a delivery day in Europe/Prague local time: a day holds 96 slots, 92 or
// 100 when the clocks change. Slots are therefore laid out from the local
// midnight of the day in UTC milliseconds, never from a fixed 24 h.
// -----------------------------------------------------------------------------

export const TIME_ZONE = 'Europe/Prague';
export const SLOT_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const partsFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** Local Prague parts of an instant: `{ date: 'YYYY-MM-DD', hour, minute }`. */
export function pragueParts(ms) {
  const parts = Object.fromEntries(partsFormat.formatToParts(ms).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/** `HH:MM` in Prague local time. */
export function formatTime(ms) {
  const { hour, minute } = pragueParts(ms);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** The calendar day after `date` (`YYYY-MM-DD`), DST-proof. */
export function addDays(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** UTC milliseconds of the local midnight starting `date` in Prague. */
export function dayStartMs(date) {
  const [y, m, d] = date.split('-').map(Number);
  const utcMidnight = Date.UTC(y, m - 1, d);
  // Prague is UTC+1 or UTC+2: the right offset is the one giving 00:00 locally.
  for (const offsetHours of [1, 2]) {
    const candidate = utcMidnight - offsetHours * HOUR_MS;
    const local = pragueParts(candidate);
    if (local.date === date && local.hour === 0 && local.minute === 0) {
      return candidate;
    }
  }
  throw new Error(`Cannot resolve the start of ${date} in ${TIME_ZONE}`);
}
