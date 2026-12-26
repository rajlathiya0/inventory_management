import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useShop } from '../App.jsx';
import { Confirm, ErrorNote, Field, useToast } from '../components/ui.jsx';

export default function ShopDetails() {
  const { shop, setShop, session, setSession } = useShop();
  const [form, setForm] = useState(shop);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const attempt = async (work) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const save = (e) => {
    e.preventDefault();
    attempt(async () => { setShop(await api('/shop', { method: 'PUT', body: form })); toast('Shop details saved'); });
  };
  const clear = () => attempt(async () => {
    await api('/sample', { method: 'DELETE' });
    try { sessionStorage.removeItem('unsaved-bill'); } catch { /* nothing kept */ }
    setShop({ ...shop, sample: false });
    toast('Sample data cleared');
    navigate('/items');
  });

  return (
    <div className="narrow">
      <form className="panel" onSubmit={save}>
        <h1>Shop details</h1>
        <p className="sub">These are printed on every receipt. The website name stays the same.</p>
        <Field label="Shop name on receipts" value={form.name} onChange={set('name')} required maxLength={60} />
        <Field label="Address">{(id) => <textarea id={id} rows={2} maxLength={200} value={form.address} onChange={set('address')} />}</Field>
        <div className="two">
          <Field label="Phone" type="tel" value={form.phone} onChange={set('phone')} maxLength={30} />
          <Field label="Tax number (optional)" value={form.taxNumber} onChange={set('taxNumber')} maxLength={30} />
        </div>
        <Field label="Message at the bottom" value={form.thanks} onChange={set('thanks')} maxLength={120} />
        {!asking && <ErrorNote>{error}</ErrorNote>}
        <button className="button" disabled={busy}>Save shop details</button>
      </form>
      {shop.sample && (
        <section className="panel">
          <h2>Start with your own items</h2>
          <p>Everything you see now is made up. Clear it when you are ready to use the shop for real.</p>
          <button type="button" className="button danger" onClick={() => setAsking(true)}>Clear sample data</button>
        </section>
      )}
      {session.hasPasscode && (
        <button type="button" className="button quiet" onClick={() => attempt(async () => { await api('/logout', { method: 'POST' }); setSession({ locked: true, hasPasscode: true }); })}>Lock this device</button>
      )}
      {asking && (
        <Confirm title="Clear all items and sales?" action="Clear sample data" busy={busy} error={error} onConfirm={clear} onClose={() => setAsking(false)}>
          This removes every item, sale and receipt, including any you added yourself while trying it out. Your shop details stay. It cannot be undone.
        </Confirm>
      )}
    </div>
  );
}
