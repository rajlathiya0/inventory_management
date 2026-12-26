import express from 'express';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabase } from './db.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const { DATABASE_URL, DATABASE_AUTH_TOKEN, APP_PASSCODE = '', PORT = 3000 } = process.env;
const dev = process.argv.includes('--dev');
// Render's free plan wipes local files, so a forgotten setting there would lose the shop's data or leave it open.
if (process.env.RENDER) {
  const missing = Object.entries({ APP_PASSCODE: APP_PASSCODE.trim(), DATABASE_URL }).filter(([, value]) => !value).map(([name]) => name);
  if (missing.length) {
    console.error(`Not starting: set ${missing.join(' and ')} under Environment in Render, then deploy again.`);
    process.exit(1);
  }
}
const root = fileURLToPath(new URL('..', import.meta.url));

const db = await openDatabase(DATABASE_URL || undefined, DATABASE_AUTH_TOKEN || undefined);
const app = createApp(db, { passcode: APP_PASSCODE.trim() });
const server = createServer(app);

if (dev) {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({ root, server: { middlewareMode: true, hmr: { server }, watch: { ignored: ['**/data/**'] } } });
  app.use(vite.middlewares);
} else {
  if (!existsSync(`${root}dist/index.html`)) {
    console.error('The website has not been built yet. Run "npm run build" first, then "npm start".');
    process.exit(1);
  }
  app.use('/assets', express.static(`${root}dist/assets`, { immutable: true, maxAge: '1y' }));
  app.use(express.static(`${root}dist`, { index: false }));
  app.get('/{*path}', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: `${root}dist` }));
}

server.listen(PORT, () => {
  console.log(`Hitesh's Inventory Manager is running. Open http://localhost:${PORT}`);
  if (!APP_PASSCODE && !dev) console.warn('APP_PASSCODE is not set, so anyone with the link can see and change the shop data.');
});
