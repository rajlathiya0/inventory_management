// Days are plain 'YYYY-MM-DD' strings in the shop's own time zone, sent by the browser.
export const isDay = (v) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && toDay(new Date(`${v}T00:00:00Z`)) === v;
export const isMonth = (v) => typeof v === 'string' && isDay(`${v}-01`);

const toDay = (date) => (Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10));

export const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return toDay(d);
};
export const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
export const lastDayOf = (month) => addDays(`${addMonths(month, 1)}-01`, -1);
export const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
export const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
