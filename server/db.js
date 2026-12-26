import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { migrate, VERSION } from './migrate.js';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS items (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     category TEXT NOT NULL,
     unit TEXT NOT NULL,
     price INTEGER NOT NULL,            -- euro cents; 0 = no price yet
     stock REAL NOT NULL DEFAULT 0,
     low_stock REAL NOT NULL DEFAULT 0, -- warn when stock falls to this
     archived INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS sales (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     client_ref TEXT UNIQUE,            -- stops a double tap saving the same sale twice
     day TEXT NOT NULL,                 -- YYYY-MM-DD in the shop's own time zone
     created_at TEXT NOT NULL,
     customer_name TEXT NOT NULL DEFAULT '',
     customer_phone TEXT NOT NULL DEFAULT '',
     payment TEXT NOT NULL,
     subtotal INTEGER NOT NULL,
     discount INTEGER NOT NULL DEFAULT 0,
     total INTEGER NOT NULL,
     paid INTEGER NOT NULL DEFAULT 1,
     cancelled INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS sale_lines (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     sale_id INTEGER NOT NULL REFERENCES sales(id),
     item_id INTEGER NOT NULL REFERENCES items(id),
     name TEXT NOT NULL,                -- copied, so old receipts never change
     unit TEXT NOT NULL,
     qty REAL NOT NULL,
     price INTEGER NOT NULL,
     cost INTEGER NOT NULL,             -- not used any more; stays so older databases still open
     amount INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS stock_moves (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     item_id INTEGER NOT NULL REFERENCES items(id),
     day TEXT NOT NULL,
     change REAL NOT NULL,
     reason TEXT NOT NULL,              -- opening | added | corrected | sale | cancelled
     created_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS sales_day ON sales(day)`,
  `CREATE INDEX IF NOT EXISTS lines_sale ON sale_lines(sale_id)`,
  `CREATE INDEX IF NOT EXISTS lines_item ON sale_lines(item_id)`,
];

export async function openDatabase(url = 'file:data/shop.db', authToken) {
  if (url.startsWith('file:')) mkdirSync(dirname(url.slice(5)) || '.', { recursive: true });
  const client = createClient({ url, authToken });
  const existing = (await client.execute(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'items'`)).rows.length > 0;
  await client.batch(existing ? SCHEMA : [...SCHEMA, `INSERT INTO settings (key, value) VALUES ('version', '${VERSION}')`], 'write');

  // Writes run one at a time, so two sales can never both take the last packet.
  let queue = Promise.resolve();
  const write = (work) => {
    const run = queue.then(async () => {
      const tx = await client.transaction('write');
      try {
        const result = await work({
          run: (sql, args = []) => tx.execute({ sql, args }),
          all: async (sql, args = []) => (await tx.execute({ sql, args })).rows.map((r) => ({ ...r })),
          get: async (sql, args = []) => {
            const row = (await tx.execute({ sql, args })).rows[0];
            return row ? { ...row } : null;
          },
        });
        await tx.commit();
        return result;
      } finally {
        tx.close();
      }
    });
    queue = run.catch(() => {});
    return run;
  };

  const all = async (sql, args = []) => (await client.execute({ sql, args })).rows.map((r) => ({ ...r }));
  const get = async (sql, args = []) => (await all(sql, args))[0] ?? null;
  const db = { all, get, write, close: () => client.close() };
  await migrate(db, url);
  return db;
}
