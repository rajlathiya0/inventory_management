import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createApp } from '../server/app.js';
import { createClient } from '@libsql/client';
import { openDatabase } from '../server/db.js';

const TODAY = '2026-12-26';
const open = [];
async function shop(options) {
  const dir = mkdtempSync(join(tmpdir(), 'shop-'));
  const db = await openDatabase(`file:${join(dir, 'test.db')}`);
  const server = createApp(db, options).listen(0);
  await new Promise((r) => server.once('listening', r));
  open.push(() => { server.close(); server.closeAllConnections(); db.close(); });
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${path}`, {
      method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body),
    });
    const raw = await res.text();
    return { status: res.status, headers: res.headers, raw, body: raw.startsWith('{') || raw.startsWith('[') ? JSON.parse(raw) : null };
  };
  const addItem = async (extra = {}) => (await call('POST', '/items', {
    name: 'Methi khakhra', category: 'Khakhra', price: 9000, stock: 10, lowStock: 3, day: TODAY, ...extra,
  })).body.id;
  let ref = 0;
  const sell = (lines, extra = {}) => call('POST', '/sales', { ref: `t${ref += 1}`, day: TODAY, today: TODAY, payment: 'cash', lines, ...extra });
  const item = async (id) => (await call('GET', `/items?today=${TODAY}`)).body.find((i) => i.id === id);
  return { call, addItem, sell, item };
}
after(() => open.forEach((close) => close()));

test('a sale takes stock, and makes a receipt with the right total', async () => {
  const s = await shop();
  const id = await s.addItem();
  const { status, body } = await s.sell([{ itemId: id, qty: 4, price: 9000 }], { discount: 1000 });
  assert.equal(status, 201);
  assert.deepEqual([body.subtotal, body.discount, body.total], [36000, 1000, 35000]);
  assert.equal((await s.item(id)).stock, 6);
});

test('selling more than there is changes nothing, even for other items on the bill', async () => {
  const s = await shop();
  const a = await s.addItem();
  const b = await s.addItem({ name: 'Bajra bhakri', stock: 1 });
  const { status, body } = await s.sell([{ itemId: a, qty: 2, price: 9000 }, { itemId: b, qty: 2, price: 8000 }]);
  assert.equal(status, 409);
  assert.match(body.error, /Only 1 of Bajra bhakri left/);
  assert.equal((await s.item(a)).stock, 10);
});

test('ten sales at once cannot oversell', async () => {
  const s = await shop();
  const id = await s.addItem({ stock: 5 });
  const results = await Promise.all(Array.from({ length: 10 }, () => s.sell([{ itemId: id, qty: 1, price: 9000 }])));
  assert.equal(results.filter((r) => r.status === 201).length, 5);
  assert.equal((await s.item(id)).stock, 0);
});

test('a repeated save of the same sale is stored once', async () => {
  const s = await shop();
  const id = await s.addItem();
  const first = await s.sell([{ itemId: id, qty: 1, price: 9000 }], { ref: 'same' });
  const again = await s.sell([{ itemId: id, qty: 1, price: 9000 }], { ref: 'same' });
  assert.equal(first.body.id, again.body.id);
  assert.equal((await s.item(id)).stock, 9);
});

test('cancelling twice puts stock back once and removes the sale from the figures', async () => {
  const s = await shop();
  const id = await s.addItem();
  const { body: sale } = await s.sell([{ itemId: id, qty: 3, price: 9000 }]);
  await s.call('POST', `/sales/${sale.id}/cancel`, { today: TODAY });
  await s.call('POST', `/sales/${sale.id}/cancel`, { today: TODAY });
  assert.equal((await s.item(id)).stock, 10);
  assert.equal((await s.call('GET', `/dashboard?today=${TODAY}`)).body.month.sales, 0);
});

test('pay later needs a name, shows as due, then can be collected', async () => {
  const s = await shop();
  const id = await s.addItem();
  const line = [{ itemId: id, qty: 1, price: 9000 }];
  assert.equal((await s.sell(line, { payment: 'later' })).status, 400);
  const { body: sale } = await s.sell(line, { payment: 'later', customerName: 'Kiran' });
  assert.equal((await s.call('GET', `/dashboard?today=${TODAY}`)).body.due.amount, 9000);
  await s.call('POST', `/sales/${sale.id}/paid`, { payment: 'card' });
  assert.equal((await s.call('GET', `/dashboard?today=${TODAY}`)).body.due.amount, 0);
});

test('item, category and daily figures all agree after a discount', async () => {
  const s = await shop();
  const a = await s.addItem();
  const b = await s.addItem({ name: 'Bajra bhakri', category: 'Bhakri', price: 8000 });
  await s.sell([{ itemId: a, qty: 2, price: 9000 }, { itemId: b, qty: 1, price: 8000 }], { discount: 2600 });
  const { body: d } = await s.call('GET', `/dashboard?today=${TODAY}`);
  assert.equal(d.month.sales, 23400);
  assert.equal(d.month.pieces, 3);
  const sum = (rows) => rows.reduce((n, r) => n + r.sales, 0);
  assert.equal(sum(d.top), 23400);
  assert.equal(sum(d.categories), 23400);
  assert.equal(sum(d.days), 23400);
});

test('stock-up suggestion follows the last 30 days', async () => {
  const s = await shop();
  const id = await s.addItem({ stock: 40 });
  await s.sell([{ itemId: id, qty: 10, price: 9000 }], { day: '2026-11-27' });
  await s.sell([{ itemId: id, qty: 20, price: 9000 }]);
  const { body } = await s.call('GET', `/report?month=2026-12&today=${TODAY}`);
  // 30 sold in 30 days, plus 10% = 33 needed, 10 on the shelf.
  assert.equal(body.stockUp[0].toStock, 23);
  assert.equal(body.stockUp[0].daysLeft, 10);
  assert.equal(body.items[0].previousQty, 10);
});

test('editing an item does not undo a sale made meanwhile', async () => {
  const s = await shop();
  const id = await s.addItem();
  await s.sell([{ itemId: id, qty: 4, price: 9000 }]);
  const edit = { name: 'Methi khakhra', category: 'Khakhra', price: 9500, lowStock: 3, day: TODAY };
  await s.call('PUT', `/items/${id}`, { ...edit, stock: 10, stockBefore: 10 });
  assert.deepEqual([(await s.item(id)).stock, (await s.item(id)).price], [6, 9500]);
});

test('bad input is refused with a clear message', async () => {
  const s = await shop();
  const id = await s.addItem();
  const base = { name: 'X', category: 'Bhakri', price: 100, day: TODAY };
  for (const wrong of [{ name: ' ' }, { price: -1 }, { price: 1.5 }, { stock: 1.5 }, { category: 'Farsan' }, { price: 0 }, { day: '2026-02-31' }]) {
    assert.equal((await s.call('POST', '/items', { ...base, ...wrong })).status, 400, JSON.stringify(wrong));
  }
  assert.equal((await s.call('POST', '/items', { ...base, name: 'METHI KHAKHRA' })).status, 409);
  assert.equal((await s.sell([])).status, 400);
  assert.equal((await s.sell([{ itemId: id, qty: 0, price: 1 }])).status, 400);
  assert.equal((await s.sell([{ itemId: id, qty: 1, price: 1 }], { day: '2026-12-27' })).status, 400);
  assert.equal((await s.sell([{ itemId: id, qty: 1, price: 100 }], { discount: 200 })).status, 400);
  assert.equal((await s.item(id)).stock, 10);
});

test('sample data loads into an empty shop only, and only sample data can be cleared', async () => {
  const s = await shop();
  assert.equal((await s.call('DELETE', '/sample')).status, 409);
  assert.equal((await s.call('POST', '/sample', { today: TODAY })).status, 201);
  assert.equal((await s.call('POST', '/sample', { today: TODAY })).status, 409);
  const { body: d } = await s.call('GET', `/dashboard?today=${TODAY}`);
  assert.ok(d.month.sales > 0 && d.top.length > 5);
  assert.equal((await s.call('DELETE', '/sample')).status, 200);
  assert.equal((await s.call('GET', `/items?today=${TODAY}`)).body.length, 0);
});

test('csv export cannot carry a spreadsheet formula', async () => {
  const s = await shop();
  const id = await s.addItem();
  await s.sell([{ itemId: id, qty: 1, price: 9000 }], { customerName: '=1+1' });
  assert.match((await s.call('GET', '/report.csv?month=2026-12')).raw, /"'=1\+1"/);
});

test('with a passcode set, data needs the passcode', async () => {
  const s = await shop({ passcode: 'khakhra' });
  assert.equal((await s.call('GET', '/shop')).status, 401);
  assert.equal((await s.call('POST', '/login', { passcode: 'nope' })).status, 401);
  const ok = await s.call('POST', '/login', { passcode: 'khakhra' });
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await s.call('GET', '/shop', undefined, { Cookie: cookie })).status, 200);
  for (let i = 0; i < 10; i += 1) await s.call('POST', '/login', { passcode: `no${i}` });
  assert.equal((await s.call('POST', '/login', { passcode: 'khakhra' })).status, 429);
});

// The tables exactly as the first version made them.
async function oldDatabase(own) {
  const file = join(mkdtempSync(join(tmpdir(), 'old-')), 'shop.db');
  const c = createClient({ url: `file:${file}` });
  await c.batch([
    `CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL, unit TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL DEFAULT 0, stock REAL NOT NULL DEFAULT 0, low_stock REAL NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
    `CREATE TABLE sales (id INTEGER PRIMARY KEY AUTOINCREMENT, client_ref TEXT UNIQUE, day TEXT NOT NULL, created_at TEXT NOT NULL, customer_name TEXT NOT NULL DEFAULT '', customer_phone TEXT NOT NULL DEFAULT '', payment TEXT NOT NULL, subtotal INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 1, cancelled INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE sale_lines (id INTEGER PRIMARY KEY AUTOINCREMENT, sale_id INTEGER NOT NULL, item_id INTEGER NOT NULL, name TEXT NOT NULL, unit TEXT NOT NULL, qty REAL NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL, amount INTEGER NOT NULL)`,
    `CREATE TABLE stock_moves (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, day TEXT NOT NULL, change REAL NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL)`,
    `INSERT INTO settings VALUES ('sample', '1')`,
    `INSERT INTO items (name, category, unit, price, stock, created_at) VALUES ('Chakri', 'Farsan', 'kg', 7000, 8.5, '2026-07-29T06:00:00.000Z')`,
    ...(own ? [`INSERT INTO items (name, category, unit, price, stock, created_at) VALUES ('My bhakri', 'Mine', 'packet', 5000, 4, '2026-12-26T10:11:12.345Z')`] : []),
  ], 'write');
  c.close();
  return file;
}

const START = 'file:';
async function reopen(file) {
  const db = await openDatabase(START + file);
  const out = {
    items: await db.all('SELECT * FROM items ORDER BY id'), sales: await db.all('SELECT * FROM sales ORDER BY id'),
    tables: (await db.all(`SELECT name FROM sqlite_master WHERE type = 'table'`)).map((r) => r.name),
  };
  db.close();
  return out;
}

test('a first-version database with own items keeps them, by the piece, waiting for a euro price', async () => {
  const file = await oldDatabase(true);
  for (let i = 0; i < 2; i += 1) { // the second start must change nothing
    const { items } = await reopen(file);
    assert.deepEqual(items.map((x) => [x.name, x.category, x.unit, x.price, x.stock]),
      [['Chakri', 'Khakhra', 'piece', 233, 9], ['My bhakri', 'Bhakri', 'piece', 0, 4]]);
  }
  assert.ok(existsSync(`${file}.before-euro`));
});

test('a first-version database with only sample items gets the new sample items', async () => {
  const { items, sales } = await reopen(await oldDatabase(false));
  assert.deepEqual([...new Set(items.map((x) => x.category))].sort(), ['Bhakri', 'Khakhra']);
  assert.ok(sales.length > 100);
});

test('a two-currency database becomes euro only: own euro data stays, real rupee sales are set aside', async () => {
  const file = await oldDatabase(false);
  const c = createClient({ url: START + file });
  await c.batch([
    `ALTER TABLE items ADD COLUMN price_eur INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE sales ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR'`,
    `DELETE FROM items`,
    `INSERT INTO items (id, name, category, unit, price, price_eur, stock, created_at) VALUES (1, 'Methi khakhra', 'Khakhra', 'piece', 1200, 40, 9, '2026-07-29T06:00:00.000Z'), (2, 'jeera', 'Bhakri', 'piece', 0, 400, 20, '2026-12-26T16:18:52.329Z')`,
    `INSERT INTO sales (id, client_ref, day, created_at, payment, subtotal, discount, total, currency) VALUES
      (1, NULL, '2026-12-20', 'x', 'upi', 12000, 2000, 10000, 'INR'), (2, 'mine', '2026-12-26', 'x', 'cash', 40, 0, 40, 'EUR'), (3, 'mine2', '2026-12-26', 'x', 'upi', 1200, 0, 1200, 'INR')`,
    `INSERT INTO sale_lines (sale_id, item_id, name, unit, qty, price, cost, amount) VALUES
      (1, 1, 'Methi khakhra', 'piece', 10, 1200, 0, 12000), (2, 1, 'Methi khakhra', 'piece', 1, 40, 0, 40), (3, 1, 'Methi khakhra', 'piece', 1, 1200, 0, 1200)`,
  ], 'write');
  c.close();
  const { items, sales, tables } = await reopen(file);
  assert.deepEqual(items.map((x) => [x.name, x.price, x.stock]), [['Methi khakhra', 40, 9], ['jeera', 400, 20]]);
  assert.deepEqual(sales.map((x) => [x.id, x.total, x.payment]), [[1, 400, 'card'], [2, 40, 'cash']]);
  assert.ok(tables.includes('rupee_sales'));
  assert.ok(!('price_eur' in items[0]) && !('currency' in sales[0]));
});
