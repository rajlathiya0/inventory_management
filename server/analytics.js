import { addDays, addMonths, daysBetween, lastDayOf, weekday } from './dates.js';

const EXTRA = 1.1; // stock 10% more than the last 30 days needed

async function totals(db, from, to) {
  const money = await db.get(
    `SELECT COUNT(*) AS bills, COALESCE(SUM(total), 0) AS sales
       FROM sales WHERE cancelled = 0 AND day BETWEEN ? AND ?`, [from, to]);
  const { pieces } = await db.get(
    `SELECT COALESCE(SUM(l.qty), 0) AS pieces FROM sale_lines l JOIN sales s ON s.id = l.sale_id
      WHERE s.cancelled = 0 AND s.day BETWEEN ? AND ?`, [from, to]);
  return { ...money, pieces };
}

/**
 * Per item, with each bill's discount shared across its lines, so that item and
 * category figures add up to the same total as the bills.
 */
const itemSales = (db, from, to) => db.all(
  `WITH sold AS (
     SELECT l.item_id, l.qty,
            l.amount * CASE WHEN s.subtotal > 0 THEN 1.0 * s.total / s.subtotal ELSE 1 END AS net
       FROM sale_lines l JOIN sales s ON s.id = l.sale_id
      WHERE s.cancelled = 0 AND s.day BETWEEN ? AND ?)
   SELECT i.id, i.name, i.unit, i.category, i.stock, i.archived, SUM(sold.qty) AS qty,
          CAST(ROUND(SUM(net)) AS INTEGER) AS sales
     FROM sold JOIN items i ON i.id = sold.item_id
    GROUP BY i.id ORDER BY qty DESC, i.name`, [from, to]);

/** How fast each item sells, from the last 30 days (fewer if the shop has just started). */
export async function stockForecast(db, today) {
  const from = addDays(today, -29);
  const first = await db.get('SELECT MIN(day) AS day FROM sales WHERE cancelled = 0');
  const span = first?.day ? Math.min(30, Math.max(7, daysBetween(first.day, today) + 1)) : 30;
  const items = await db.all('SELECT * FROM items WHERE archived = 0 ORDER BY name COLLATE NOCASE');
  const sold = new Map((await itemSales(db, from, today)).map((r) => [r.id, r.qty]));
  return items.map((item) => {
    const sold30 = sold.get(item.id) ?? 0;
    const perDay = sold30 / span;
    return {
      ...item,
      sold30,
      daysLeft: perDay > 0 ? Math.floor(item.stock / perDay + 1e-9) : null,
      toStock: Math.max(0, Math.ceil(perDay * 30 * EXTRA - item.stock - 1e-9)),
    };
  });
}

export async function dashboard(db, today, range) {
  const month = today.slice(0, 7);
  const lastMonth = addMonths(month, -1);
  // Compare like with like: the 1st to the 26th against the 1st to the 26th.
  const sameDayLastMonth = [`${lastMonth}-${today.slice(8)}`, lastDayOf(lastMonth)].sort()[0];
  const from = addDays(today, -(range - 1));

  const daily = await db.all(
    `SELECT day, SUM(total) AS sales, COUNT(*) AS bills FROM sales
      WHERE cancelled = 0 AND day BETWEEN ? AND ? GROUP BY day`, [from, today]);
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const days = Array.from({ length: range }, (_, i) => {
    const day = addDays(from, i);
    return { day, sales: byDay.get(day)?.sales ?? 0, bills: byDay.get(day)?.bills ?? 0 };
  });

  const first = await db.get('SELECT MIN(day) AS day FROM sales WHERE cancelled = 0');
  const weekdays = Array.from({ length: 7 }, (_, d) => {
    const matching = days.filter((x) => weekday(x.day) === d && first?.day && x.day >= first.day);
    const sum = matching.reduce((n, x) => n + x.sales, 0);
    return { weekday: d, average: matching.length ? Math.round(sum / matching.length) : 0 };
  });

  const perItem = await itemSales(db, from, today);
  const categories = new Map();
  for (const r of perItem) categories.set(r.category, (categories.get(r.category) ?? 0) + r.sales);

  const items = await stockForecast(db, today);
  const due = await db.get(
    'SELECT COUNT(*) AS bills, COALESCE(SUM(total), 0) AS amount FROM sales WHERE cancelled = 0 AND paid = 0');
  const month1 = `${month}-01`;

  return {
    today: await totals(db, today, today),
    month: await totals(db, month1, today),
    lastMonthSoFar: await totals(db, `${lastMonth}-01`, sameDayLastMonth),
    range: await totals(db, from, today),
    due,
    stockValue: items.reduce((n, i) => n + i.price * i.stock, 0),
    days,
    weekdays,
    categories: [...categories].map(([name, sales]) => ({ name, sales })).sort((a, b) => b.sales - a.sales),
    top: perItem,
    best: (await itemSales(db, addDays(today, -29), today)).slice(0, 3),
    items,
  };
}

export async function monthlyReport(db, month, today) {
  const start = `${month}-01`;
  const end = lastDayOf(month);
  const previous = addMonths(month, -1);
  const sixAgo = addMonths(month, -5);

  const rows = await db.all(
    `SELECT substr(day, 1, 7) AS month, SUM(total) AS sales FROM sales
      WHERE cancelled = 0 AND day BETWEEN ? AND ? GROUP BY 1`, [`${sixAgo}-01`, end]);
  const byMonth = new Map(rows.map((r) => [r.month, r.sales]));

  const now = await itemSales(db, start, end);
  const before = new Map((await itemSales(db, `${previous}-01`, lastDayOf(previous))).map((r) => [r.id, r.qty]));
  const soldIds = new Set(now.map((r) => r.id));
  const forecast = await stockForecast(db, today);
  const best = await db.get(
    `SELECT day, SUM(total) AS sales FROM sales WHERE cancelled = 0 AND day BETWEEN ? AND ?
      GROUP BY day ORDER BY sales DESC, day LIMIT 1`, [start, end]);

  return {
    month,
    totals: await totals(db, start, end),
    previous: await totals(db, `${previous}-01`, lastDayOf(previous)),
    bestDay: best,
    months: Array.from({ length: 6 }, (_, i) => {
      const m = addMonths(sixAgo, i);
      return { month: m, sales: byMonth.get(m) ?? 0 };
    }),
    items: now.map((r) => ({
      id: r.id, name: r.name, unit: r.unit, category: r.category, qty: r.qty, previousQty: before.get(r.id) ?? 0,
      sales: r.sales,
    })),
    notSold: forecast.filter((i) => !soldIds.has(i.id) && i.stock > 0 && i.created_at.slice(0, 10) <= end)
      .map(({ id, name, unit, stock }) => ({ id, name, unit, stock })),
    stockUp: forecast.filter((i) => i.toStock > 0).sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999)),
  };
}
