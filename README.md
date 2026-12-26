# Hitesh's Inventory Manager

A website for Hitesh to keep track of items, record sales, give receipts and see what to stock up.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. On the first visit, choose **Try it with sample data** to see every page filled in.
When you are ready, use **Clear sample data** under Shop details (the shop icon, top right).

The data is saved in `data/shop.db`. Copy that file to make a backup.

## Put it online

The site needs a host that runs Node.js. A static host such as GitHub Pages will not work.

> **Set `APP_PASSCODE` before you share the link.** Without it, anyone who finds the address can see
> customers' names and phone numbers, and change the stock.

### Free option: Render + Turso

Render's free plan erases files whenever the site sleeps or restarts, so the data must live in a separate
database. Turso has a free plan and works with this code as it is.

1. Create a database at https://turso.tech, in Europe. Copy its address (`libsql://...`) and create a token.
2. Test it from your computer: copy `.env.example` to `.env`, fill in `APP_PASSCODE`, `DATABASE_URL` and
   `DATABASE_AUTH_TOKEN`, and run `npm run dev`. Add an item, stop, start again, and check it is still there.
   Delete `.env` afterwards, or your computer keeps changing the real shop data.
3. Put this folder in a **private** GitHub repository. `data/`, `.env` and `node_modules/` are left out by `.gitignore`.
4. On https://render.com choose **New > Blueprint** and pick the repository. It reads `render.yaml`.
5. Fill in the same three values. The site refuses to start on Render without the passcode and the database.

The online database starts empty: nothing from `data/shop.db` on your computer goes online.

Two things to know about the free plans: Render sleeps after 15 quiet minutes, so the first visit after that
takes about a minute. Turso archives a free database after 10 days without use; you can wake it from Turso.

### Any host with a permanent disk

Run `npm ci && npm run build`, then `npm start`. Set `APP_PASSCODE`, and point `DATABASE_URL` at the disk,
for example `file:/var/data/shop.db`. No Turso needed. Use HTTPS.

## How the numbers work

- All prices and sales are in **euros**.
- **Stock up** is what sold in the last 30 days, plus 10%, minus what is on the shelf now.
- **Will last** is the stock divided by the average sold per day over the last 30 days.
- A **cancelled sale** puts its items back in stock and leaves every figure.
- The receipt is a simple sales receipt. It does not work out GST or VAT.

## For whoever looks after the code

| Folder | What is in it |
|---|---|
| `src/colors.js` | Colours for categories and flavours |
| `server/` | Express API, SQLite/libSQL database, analysis |
| `src/` | React pages and components |
| `test/` | Server tests. Run with `npm test` |

Money is stored as whole euro cents, and dates as `YYYY-MM-DD` in the shop's own time zone.
