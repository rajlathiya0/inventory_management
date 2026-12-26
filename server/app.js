import express from 'express';
import { passcodeLock } from './auth.js';
import { dashboard, monthlyReport, stockForecast } from './analytics.js';
import { isDay, isMonth, lastDayOf } from './dates.js';
import { loadSample } from './sample.js';

const UNIT = 'piece';
export const CATEGORIES = ['Khakhra', 'Bhakri'];
export const PAYMENTS = ['cash', 'card', 'later'];
const SHOP = {
  name: "Hitesh's Khakhra", address: '', phone: '', taxNumber: '',
  thanks: 'Thank you! Please visit again.',
};

class Problem extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const text = (value, label, max, required = false) => {
  const out = String(value ?? '').trim();
  if (required && !out) throw new Problem(`Enter ${label}.`);
  if (out.length > max) throw new Problem(`Keep ${label} under ${max} characters.`);
  return out;
};
const money = (value, label) => {
  if (!Number.isInteger(value) || value < 0 || value > 1e9) throw new Problem(`Enter ${label} as an amount, 0 or more.`);
  return value;
};
const amount = (value, label, { min = 0 } = {}) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > 1e6) throw new Problem(`Enter ${label} as a number.`);
  if (!Number.isInteger(value)) throw new Problem(`Use a whole number for ${label}.`);
  return value;
};
const day = (value) => {
  if (!isDay(value)) throw new Problem('Pick a valid date.');
  return value;
};
const id = (value) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Problem('Not found.', 404);
  return n;
};
const now = () => new Date().toISOString();

const readItem = (b = {}) => {
  if (!CATEGORIES.includes(b.category)) throw new Problem('Choose Khakhra or Bhakri.');
  const price = money(b.price ?? 0, 'the price');
  if (!price) throw new Problem('Enter the price.');
  return {
    name: text(b.name, 'the item name', 80, true),
    category: b.category,
    price,
    low: amount(b.lowStock ?? 0, 'the low stock level'),
  };
};

export function createApp(db, { passcode = '' } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
    next();
  });
  app.use('/api', express.json({ limit: '200kb' }), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  const lock = passcodeLock(passcode);
  lock.routes(app);
  app.use('/api', lock.guard);

  // ---- Shop details -------------------------------------------------------
  const readShop = async () => {
    const saved = Object.fromEntries((await db.all('SELECT key, value FROM settings')).map((r) => [r.key, r.value]));
    const { sample, version: _version, ...rest } = saved;
    return { ...SHOP, ...rest, sample: sample === '1' };
  };
  app.get('/api/shop', async (_req, res) => res.json(await readShop()));
  app.put('/api/shop', async (req, res) => {
    const b = req.body ?? {};
    const next = {
      name: text(b.name, 'the shop name', 60, true),
      address: text(b.address, 'the address', 200),
      phone: text(b.phone, 'the phone number', 30),
      taxNumber: text(b.taxNumber, 'the tax number', 30),
      thanks: text(b.thanks, 'the message', 120),
    };
    await db.write(async (tx) => {
      for (const [k, v] of Object.entries(next)) {
        await tx.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [k, v]);
      }
    });
    res.json(await readShop());
  });

  // ---- Items --------------------------------------------------------------
  app.get('/api/items', async (req, res) => res.json(await stockForecast(db, day(req.query.today))));

  const nameIsFree = async (tx, name, exceptId = 0) => {
    const clash = await tx.get('SELECT id FROM items WHERE archived = 0 AND lower(name) = lower(?) AND id <> ?', [name, exceptId]);
    if (clash) throw new Problem(`"${name}" is already in your items. Add stock to it instead.`, 409);
  };
  const move = (tx, itemId, onDay, change, reason) => tx.run(
    'INSERT INTO stock_moves (item_id, day, change, reason, created_at) VALUES (?,?,?,?,?)', [itemId, onDay, change, reason, now()]);

  app.post('/api/items', async (req, res) => {
    const item = readItem(req.body);
    const stock = amount(req.body.stock ?? 0, 'the count');
    const today = day(req.body.day);
    const newId = await db.write(async (tx) => {
      await nameIsFree(tx, item.name);
      const { lastInsertRowid } = await tx.run(
        'INSERT INTO items (name, category, unit, price, stock, low_stock, created_at) VALUES (?,?,?,?,?,?,?)',
        [item.name, item.category, UNIT, item.price, stock, item.low, now()]);
      if (stock) await move(tx, Number(lastInsertRowid), today, stock, 'opening');
      return Number(lastInsertRowid);
    });
    res.status(201).json({ id: newId });
  });

  app.put('/api/items/:id', async (req, res) => {
    const itemId = id(req.params.id);
    const item = readItem(req.body);
    const stock = amount(req.body.stock, 'the count');
    const today = day(req.body.day);
    await db.write(async (tx) => {
      const old = await tx.get('SELECT stock FROM items WHERE id = ? AND archived = 0', [itemId]);
      if (!old) throw new Problem('That item is no longer in your list.', 404);
      await nameIsFree(tx, item.name, itemId);
      // Only touch the count if it was edited here, so a sale made meanwhile is not undone.
      const change = stock - amount(req.body.stockBefore ?? old.stock, 'the count');
      const left = old.stock + change;
      if (left < 0) throw new Problem('The count changed while you were editing. Reopen the item and try again.', 409);
      await tx.run('UPDATE items SET name=?, category=?, price=?, low_stock=?, stock=? WHERE id=?',
        [item.name, item.category, item.price, item.low, left, itemId]);
      if (change) await move(tx, itemId, today, change, 'corrected');
    });
    res.json({ ok: true });
  });

  app.post('/api/items/:id/stock', async (req, res) => {
    const itemId = id(req.params.id);
    const today = day(req.body?.day);
    const stock = await db.write(async (tx) => {
      const item = await tx.get('SELECT id FROM items WHERE id = ? AND archived = 0', [itemId]);
      if (!item) throw new Problem('That item is no longer in your list.', 404);
      const add = amount(req.body.add, 'how many to add', { min: 1 });
      await tx.run('UPDATE items SET stock = stock + ? WHERE id = ?', [add, itemId]);
      await move(tx, itemId, today, add, 'added');
      return (await tx.get('SELECT stock FROM items WHERE id = ?', [itemId])).stock;
    });
    res.json({ stock });
  });

  // Removed items are hidden, not erased, so past receipts and reports stay right.
  app.delete('/api/items/:id', async (req, res) => {
    const itemId = id(req.params.id);
    await db.write((tx) => tx.run('UPDATE items SET archived = 1 WHERE id = ?', [itemId]));
    res.json({ ok: true });
  });

  // ---- Sales and receipts -------------------------------------------------
  const readSale = async (saleId) => {
    const sale = await db.get('SELECT * FROM sales WHERE id = ?', [saleId]);
    if (!sale) throw new Problem('There is no receipt with that number.', 404);
    const lines = await db.all('SELECT item_id, name, unit, qty, price, amount FROM sale_lines WHERE sale_id = ? ORDER BY id', [saleId]);
    return { ...sale, lines };
  };

  app.get('/api/sales', async (req, res) => {
    const q = text(req.query.q, 'the search', 80);
    const where = [];
    const args = [];
    if (req.query.show === 'due') where.push('paid = 0 AND cancelled = 0');
    if (req.query.show === 'cancelled') where.push('cancelled = 1');
    if (q) {
      const number = q.match(/^r?-?0*(\d+)$/i)?.[1] ?? '';
      const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      where.push(`(customer_name LIKE ? ESCAPE '\\' OR customer_phone LIKE ? ESCAPE '\\' OR CAST(id AS TEXT) = ?
        OR id IN (SELECT sale_id FROM sale_lines WHERE name LIKE ? ESCAPE '\\'))`);
      args.push(like, like, number, like);
    }
    const page = Math.max(0, Math.min(10_000, Math.floor(Number(req.query.page)) || 0));
    const rows = await db.all(
      `SELECT s.*, (SELECT group_concat(name, ', ') FROM sale_lines WHERE sale_id = s.id) AS summary
         FROM sales s ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY day DESC, id DESC LIMIT 41 OFFSET ?`, [...args, page * 40]);
    res.json({ sales: rows.slice(0, 40), more: rows.length > 40 });
  });

  app.get('/api/sales/:id', async (req, res) => res.json(await readSale(id(req.params.id))));

  app.post('/api/sales', async (req, res) => {
    const b = req.body ?? {};
    const onDay = day(b.day);
    if (onDay > day(b.today)) throw new Problem('The sale date cannot be in the future.');
    if (!PAYMENTS.includes(b.payment)) throw new Problem('Choose how the customer paid.');
    const ref = text(b.ref, 'the sale reference', 60, true);
    const customer = text(b.customerName, 'the customer name', 80);
    const phone = text(b.customerPhone, 'the phone number', 30);
    if (b.payment === 'later' && !customer) throw new Problem('Enter the customer name, so you know who has to pay later.');
    if (!Array.isArray(b.lines) || !b.lines.length) throw new Problem('Add at least one item to the sale.');
    if (b.lines.length > 100) throw new Problem('A sale can have up to 100 items.');
    if (new Set(b.lines.map((l) => l?.itemId)).size !== b.lines.length) throw new Problem('The same item is in this sale twice.');

    const saleId = await db.write(async (tx) => {
      const already = await tx.get('SELECT id FROM sales WHERE client_ref = ?', [ref]);
      if (already) return already.id;

      const lines = [];
      for (const line of b.lines) {
        const item = await tx.get('SELECT * FROM items WHERE id = ? AND archived = 0', [id(line?.itemId)]);
        if (!item) throw new Problem('One of these items is no longer in your list. Remove it and try again.', 409);
        const qty = amount(line.qty, `the quantity of ${item.name}`, { min: 1 });
        const price = money(line.price, `the price of ${item.name}`);
        const { rowsAffected } = await tx.run(
          'UPDATE items SET stock = stock - ? WHERE id = ? AND stock >= ?', [qty, item.id, qty]);
        if (!rowsAffected) throw new Problem(`Only ${item.stock} of ${item.name} left. Add stock first, or sell fewer.`, 409);
        lines.push({ item, qty, price, amount: Math.round(price * qty) });
      }
      const subtotal = lines.reduce((n, l) => n + l.amount, 0);
      const discount = money(b.discount ?? 0, 'the discount');
      if (discount > subtotal) throw new Problem('The discount is more than the bill.');

      const { lastInsertRowid } = await tx.run(
        `INSERT INTO sales (client_ref, day, created_at, customer_name, customer_phone, payment, subtotal, discount, total, paid)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [ref, onDay, now(), customer, phone, b.payment, subtotal, discount, subtotal - discount, b.payment === 'later' ? 0 : 1]);
      const newId = Number(lastInsertRowid);
      for (const l of lines) {
        await tx.run('INSERT INTO sale_lines (sale_id, item_id, name, unit, qty, price, cost, amount) VALUES (?,?,?,?,?,?,?,?)',
          [newId, l.item.id, l.item.name, l.item.unit, l.qty, l.price, 0, l.amount]);
        await move(tx, l.item.id, onDay, -l.qty, 'sale');
      }
      return newId;
    });
    res.status(201).json(await readSale(saleId));
  });

  app.post('/api/sales/:id/paid', async (req, res) => {
    const saleId = id(req.params.id);
    if (!PAYMENTS.includes(req.body?.payment) || req.body.payment === 'later') throw new Problem('Choose how the customer paid.');
    await db.write((tx) => tx.run('UPDATE sales SET paid = 1, payment = ? WHERE id = ? AND paid = 0 AND cancelled = 0', [req.body.payment, saleId]));
    res.json(await readSale(saleId));
  });

  app.post('/api/sales/:id/cancel', async (req, res) => {
    const saleId = id(req.params.id);
    const today = day(req.body?.today);
    await db.write(async (tx) => {
      const { rowsAffected } = await tx.run('UPDATE sales SET cancelled = 1 WHERE id = ? AND cancelled = 0', [saleId]);
      if (!rowsAffected) return; // unknown or already cancelled: never put stock back twice
      for (const l of await tx.all('SELECT item_id, qty FROM sale_lines WHERE sale_id = ?', [saleId])) {
        await tx.run('UPDATE items SET stock = stock + ? WHERE id = ?', [l.qty, l.item_id]);
        await move(tx, l.item_id, today, l.qty, 'cancelled');
      }
    });
    res.json(await readSale(saleId));
  });

  // ---- Analysis -----------------------------------------------------------
  app.get('/api/dashboard', async (req, res) => {
    const range = [7, 30, 84].includes(Number(req.query.range)) ? Number(req.query.range) : 30;
    res.json(await dashboard(db, day(req.query.today), range));
  });
  const month = (value) => {
    if (!isMonth(value)) throw new Problem('Pick a valid month.');
    return value;
  };
  app.get('/api/report', async (req, res) => res.json(await monthlyReport(db, month(req.query.month), day(req.query.today))));

  app.get('/api/report.csv', async (req, res) => {
    const m = month(req.query.month);
    const rows = await db.all(
      `SELECT s.id, s.day, s.customer_name, s.payment, s.paid, s.cancelled, l.name, l.qty, l.unit, l.price, l.amount
         FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.day BETWEEN ? AND ? ORDER BY s.day, s.id, l.id`,
      [`${m}-01`, lastDayOf(m)]);
    // A leading quote stops spreadsheets from running a name like "=..." as a formula.
    const cell = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const out = [['Receipt', 'Date', 'Customer', 'Payment', 'Status', 'Item', 'Quantity', 'Unit', 'Price (€)', 'Amount before discount (€)'],
      ...rows.map((r) => [`R-${String(r.id).padStart(4, '0')}`, r.day, r.customer_name, r.payment,
        r.cancelled ? 'cancelled' : r.paid ? 'paid' : 'to collect', r.name, r.qty, r.unit, (r.price / 100).toFixed(2), (r.amount / 100).toFixed(2)])];
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="sales-${m}.csv"` });
    res.send(`\uFEFF${out.map((r) => r.map(cell).join(',')).join('\r\n')}`);
  });

  // ---- Sample data --------------------------------------------------------
  app.post('/api/sample', async (req, res) => {
    const today = day(req.body?.today);
    await db.write(async (tx) => {
      if (await tx.get('SELECT id FROM items LIMIT 1')) throw new Problem('You already have items, so sample data was not added.', 409);
      await loadSample(tx, today);
      await tx.run(`INSERT INTO settings (key, value) VALUES ('sample', '1') ON CONFLICT(key) DO UPDATE SET value = '1'`);
    });
    res.status(201).json({ ok: true });
  });
  // Only works while sample data is loaded, so real records can never be wiped from the site.
  app.delete('/api/sample', async (_req, res) => {
    await db.write(async (tx) => {
      const on = await tx.get(`SELECT value FROM settings WHERE key = 'sample' AND value = '1'`);
      if (!on) throw new Problem('There is no sample data to clear.', 409);
      for (const table of ['stock_moves', 'sale_lines', 'sales', 'items']) await tx.run(`DELETE FROM ${table}`);
      await tx.run(`DELETE FROM sqlite_sequence`);
      await tx.run(`DELETE FROM settings WHERE key = 'sample'`);
    });
    res.json({ ok: true });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use('/api', (err, _req, res, _next) => {
    if (err instanceof Problem) return res.status(err.status).json({ error: err.message });
    if (err.type?.startsWith('entity.')) return res.status(400).json({ error: 'That request could not be read.' });
    console.error(err);
    res.status(500).json({ error: 'The server had a problem and nothing was saved. Try again in a moment.' });
  });
  return app;
}
