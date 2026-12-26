/** Amounts are whole cents everywhere; only this turns them into text. */
export const money = (cents) => new Intl.NumberFormat('en-IE', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2,
}).format(cents / 100);
/** Drops the cents from bigger amounts, where they only get in the way. */
export const roundMoney = (cents) => money(cents < 10_000 ? cents : Math.round(cents / 100) * 100);

export function axisMoney(maxCents) {
  const [size, mark] = maxCents < 1_000_000 ? [100, ''] : [100_000, 'K'];
  return (cents) => (cents === 0 ? '0' : `${new Intl.NumberFormat('en-IE', { maximumFractionDigits: 1 }).format(cents / size)}${mark}`);
}

export const toCents = (value) => Math.round(Number(value || 0) * 100);
export const fromCents = (cents) => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));

export const number = (n) => new Intl.NumberFormat('en-IE', { maximumFractionDigits: 3 }).format(n);
const PLURAL = { packet: 'packets', piece: 'pieces', box: 'boxes', jar: 'jars', kg: 'kg' };
export const units = (n, unit) => (n === 1 ? unit : PLURAL[unit]);
export const count = (n, unit) => `${number(n)} ${units(n, unit)}`;

export const PAYMENT = { cash: 'Cash', card: 'Card', later: 'Pay later' };
export const receiptNo = (id) => `R-${String(id).padStart(4, '0')}`;

const pad = (n) => String(n).padStart(2, '0');
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const show = (day, options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`));
export const longDay = (day) => show(day, { weekday: 'long', day: 'numeric', month: 'long' });
export const fullDay = (day) => show(day, { day: 'numeric', month: 'short', year: 'numeric' });
export const shortDay = (day) => show(day, { day: 'numeric', month: 'short' });
export const monthName = (month) => show(`${month}-01`, { month: 'long', year: 'numeric' });
export const monthOnly = (month) => show(`${month}-01`, { month: 'long' });
export const shortMonth = (month) => show(`${month}-01`, { month: 'short' });
export const time = (iso) => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Opens WhatsApp with the text ready. Only a number with its country code (+49…) opens that person's chat. */
export function whatsappLink(text, phone = '') {
  const digits = phone.replace(/\D/g, '');
  const to = /^\s*\+/.test(phone) ? digits : digits.startsWith('00') ? digits.slice(2) : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
