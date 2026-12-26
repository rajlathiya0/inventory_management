import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'shop_session';
const digest = (secret, text) => createHmac('sha256', secret).update(text).digest('hex');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** One shared passcode, set with APP_PASSCODE. With no passcode set, the site is open to anyone. */
export function passcodeLock(passcode) {
  const token = passcode ? digest(passcode, 'signed-in') : '';
  const tries = new Map(); // ip -> { count, until }

  const signedIn = (req) => {
    if (!passcode) return true;
    const found = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
    return Boolean(found) && same(found.slice(COOKIE.length + 1), token);
  };

  return {
    routes(app) {
      app.get('/api/session', (req, res) => res.json({ locked: !signedIn(req), hasPasscode: Boolean(passcode) }));

      app.post('/api/login', (req, res) => {
        const now = Date.now();
        const entry = tries.get(req.ip);
        const recent = entry && entry.until > now ? entry : { count: 0, until: now + 15 * 60_000 };
        if (recent.count >= 10) {
          return res.status(429).json({ error: 'Too many wrong tries. Wait 15 minutes, then try again.' });
        }
        const given = String(req.body?.passcode ?? '');
        if (!passcode || !same(digest(passcode, given), digest(passcode, passcode))) {
          tries.set(req.ip, { ...recent, count: recent.count + 1 });
          return res.status(401).json({ error: 'That passcode is not right. Check it and try again.' });
        }
        tries.delete(req.ip);
        res.cookie(COOKIE, token, {
          httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 90 * 86_400_000, path: '/',
        });
        res.json({ ok: true });
      });

      app.post('/api/logout', (_req, res) => {
        res.clearCookie(COOKIE, { path: '/' });
        res.json({ ok: true });
      });
    },
    guard: (req, res, next) =>
      signedIn(req) ? next() : res.status(401).json({ error: 'Enter the passcode to continue.', locked: true }),
  };
}
