import { copyFileSync } from 'node:fs';
import { loadSample } from './sample.js';

export const VERSION = '3';
const MADE_UP = `created_at LIKE '%T06:00:00.000Z'`; // only sample items carry this exact time

const localDay = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

/**
 * Brings older shop data up to date: everything in euros, sold by the piece, in two categories.
 * The old file is copied first. Nothing is converted from rupees, except in made-up sample data.
 */
export async function migrate(db, url) {
  if ((await db.get(`SELECT value FROM settings WHERE key = 'version'`))?.value === VERSION) return;
  if (url.startsWith('file:')) {
    const backup = `${url.slice(5)}.before-euro`;
    copyFileSync(url.slice(5), backup);
    console.log(`Updating the shop data to euros. The old version is kept in ${backup}`);
  }
  const first = !(await db.all('PRAGMA table_info(items)')).some((c) => c.name === 'price_eur');

  await db.write(async (tx) => {
    const sample = await tx.get(`SELECT value FROM settings WHERE key = 'sample' AND value = '1'`);
    let reload = false;
    if (first) {
      await tx.run('ALTER TABLE items ADD COLUMN price_eur INTEGER NOT NULL DEFAULT 0');
      await tx.run(`ALTER TABLE sales ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR'`);
      if ((await tx.get(`SELECT value FROM settings WHERE key = 'currency'`))?.value === 'EUR') {
        await tx.run('UPDATE items SET price_eur = price');
        await tx.run(`UPDATE sales SET currency = 'EUR'`);
      }
      await tx.run(`UPDATE items SET unit = 'piece', stock = ROUND(stock), low_stock = ROUND(low_stock),
        category = CASE WHEN name LIKE '%bhakri%' OR category LIKE '%bhakri%' THEN 'Bhakri' ELSE 'Khakhra' END`);
      reload = Boolean(sample) && !(await tx.get(`SELECT id FROM items WHERE NOT ${MADE_UP} LIMIT 1`));
      if (reload) for (const table of ['stock_moves', 'sale_lines', 'sales', 'items']) await tx.run(`DELETE FROM ${table}`);
    }
    if (sample) {
      // Made-up rupee sales become made-up euro sales, so the graphs stay full.
      const pretend = `SELECT id FROM sales WHERE currency = 'INR' AND client_ref IS NULL`;
      await tx.run(`UPDATE items SET price_eur = MAX(1, ROUND(price / 30.0)) WHERE price_eur = 0 AND ${MADE_UP}`);
      await tx.run(`UPDATE sale_lines SET price = (SELECT price_eur FROM items WHERE id = item_id) WHERE sale_id IN (${pretend})`);
      await tx.run(`UPDATE sale_lines SET amount = ROUND(price * qty) WHERE sale_id IN (${pretend})`);
      await tx.run(`UPDATE sales SET subtotal = (SELECT SUM(amount) FROM sale_lines WHERE sale_id = sales.id), discount = 0,
        payment = CASE payment WHEN 'upi' THEN 'card' ELSE payment END WHERE id IN (${pretend})`);
      await tx.run(`UPDATE sales SET total = subtotal, currency = 'EUR' WHERE id IN (${pretend})`);
    }
    // Real rupee sales cannot be counted as euros. They are set aside, not deleted.
    if (await tx.get(`SELECT id FROM sales WHERE currency = 'INR' LIMIT 1`)) {
      const rupee = `SELECT id FROM sales WHERE currency = 'INR'`;
      await tx.run(`CREATE TABLE rupee_sale_lines AS SELECT * FROM sale_lines WHERE sale_id IN (${rupee})`);
      await tx.run(`CREATE TABLE rupee_sales AS SELECT * FROM sales WHERE currency = 'INR'`);
      await tx.run(`DELETE FROM sale_lines WHERE sale_id IN (${rupee})`);
      await tx.run(`DELETE FROM sales WHERE currency = 'INR'`);
    }
    await tx.run('UPDATE items SET price = price_eur');
    await tx.run('ALTER TABLE items DROP COLUMN price_eur');
    await tx.run('ALTER TABLE sales DROP COLUMN currency');
    if (reload) await loadSample(tx, localDay());
    await tx.run(`DELETE FROM settings WHERE key = 'currency'`);
    await tx.run(`INSERT INTO settings (key, value) VALUES ('version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [VERSION]);
  });
}
