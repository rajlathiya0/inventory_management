import { addDays, weekday } from './dates.js';

// name, category, price in cents, stock now, warn at, how popular
const ITEMS = [
  ['Methi khakhra', 'Khakhra', 40, 420, 150, 10],
  ['Jeera khakhra', 'Khakhra', 40, 120, 150, 9],
  ['Masala khakhra', 'Khakhra', 45, 560, 150, 8],
  ['Plain khakhra', 'Khakhra', 35, 480, 120, 5],
  ['Pani puri khakhra', 'Khakhra', 50, 70, 100, 5],
  ['Garlic khakhra', 'Khakhra', 45, 260, 80, 3],
  ['Beetroot khakhra', 'Khakhra', 55, 190, 60, 2],
  ['Bajra bhakri', 'Bhakri', 60, 45, 120, 7],
  ['Biscuit bhakri', 'Bhakri', 70, 300, 100, 6],
  ['Jowar bhakri', 'Bhakri', 60, 230, 80, 3],
  ['Methi bhakri', 'Bhakri', 75, 240, 80, 4],
  ['Ragi bhakri', 'Bhakri', 80, 150, 50, 0],
];
const NAMES = ['', '', '', '', 'Meena Shah', 'Kiran Patel', 'Bhavna Joshi', 'Suresh Mehta', 'Alpa Desai'];

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Made-up items and about five months of made-up sales, so the charts can be tried out. */
export async function loadSample(tx, today) {
  const rand = seeded(11);
  const stamp = new Date().toISOString();
  const start = addDays(today, -150);
  const items = [];
  for (const [name, category, price, stock, low, weight] of ITEMS) {
    const { lastInsertRowid } = await tx.run(
      `INSERT INTO items (name, category, unit, price, stock, low_stock, created_at) VALUES (?,?,?,?,?,?,?)`,
      [name, category, 'piece', price, stock, low, `${start}T06:00:00.000Z`]);
    const id = Number(lastInsertRowid);
    items.push({ id, name, price, weight });
    await tx.run(`INSERT INTO stock_moves (item_id, day, change, reason, created_at) VALUES (?,?,?,'opening',?)`,
      [id, today, stock, stamp]);
  }
  const totalWeight = items.reduce((n, i) => n + i.weight, 0);
  const pick = () => {
    let r = rand() * totalWeight;
    return items.find((i) => (r -= i.weight) < 0) ?? items[0];
  };

  const sales = [];
  const lines = [];
  let saleId = 0;
  for (let n = 0; n <= 150; n += 1) {
    const day = addDays(start, n);
    const busy = [1.25, 0.7, 0.75, 0.8, 0.9, 1.15, 1.5][weekday(day)];
    const bills = Math.round((2 + rand() * 3) * busy * (0.8 + n / 380));
    for (let b = 0; b < bills; b += 1) {
      const chosen = new Map();
      const count = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < count; k += 1) {
        const item = pick();
        chosen.set(item.id, { item, qty: 5 * (1 + Math.floor(rand() * 4)) });
      }
      saleId += 1;
      let subtotal = 0;
      for (const { item, qty } of chosen.values()) {
        const amount = item.price * qty;
        subtotal += amount;
        lines.push([saleId, item.id, item.name, 'piece', qty, item.price, 0, amount]);
      }
      const discount = subtotal > 2000 && rand() < 0.3 ? 100 : 0;
      const late = n > 135 && rand() < 0.06;
      const payment = late ? 'later' : rand() < 0.65 ? 'cash' : 'card';
      const hour = 4 + Math.floor((b / Math.max(1, bills)) * 10);
      sales.push([saleId, day, `${day}T${String(hour).padStart(2, '0')}:${String(Math.floor(rand() * 60)).padStart(2, '0')}:00.000Z`,
        late ? 'Kiran Patel' : NAMES[Math.floor(rand() * NAMES.length)], payment, subtotal, discount, subtotal - discount, late ? 0 : 1]);
    }
  }
  const insertMany = async (sql, rows) => {
    for (let i = 0; i < rows.length; i += 50) {
      const part = rows.slice(i, i + 50);
      await tx.run(`${sql} VALUES ${part.map((r) => `(${r.map(() => '?').join(',')})`).join(',')}`, part.flat());
    }
  };
  await insertMany('INSERT INTO sales (id, day, created_at, customer_name, payment, subtotal, discount, total, paid)', sales);
  await insertMany('INSERT INTO sale_lines (sale_id, item_id, name, unit, qty, price, cost, amount)', lines);
}
