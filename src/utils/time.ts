// All dates and slots are in Bangladesh time (UTC+6, no daylight saving),
// whatever timezone the server runs in. Vercel runs in UTC.
const BD_OFFSET_MS = 6 * 60 * 60 * 1000;

function bdNow() {
  return new Date(Date.now() + BD_OFFSET_MS);
}

// Today's date in Bangladesh as 'YYYY-MM-DD'.
export function todayBD() {
  return bdNow().toISOString().slice(0, 10);
}

// The current hour in Bangladesh (0-23).
export function currentHourBD() {
  return bdNow().getUTCHours();
}

// Is this slot already in the past?
export function isPastSlot(date: string, slot: number) {
  const today = todayBD();
  if (date < today) return true; // 'YYYY-MM-DD' strings compare correctly
  if (date > today) return false;
  return slot <= currentHourBD();
}
