import { useState } from 'react';
import { api } from '../api.js';
import { count, today, units } from '../format.js';
import { Dialog, ErrorNote, Field, numberProps, useToast } from './ui.jsx';

export default function AddStock({ item, suggested, onClose, onDone }) {
  const [add, setAdd] = useState(suggested ? String(suggested) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const quick = [25, 50, 100];

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { stock } = await api(`/items/${item.id}/stock`, { method: 'POST', body: { add: Number(add), day: today() } });
      toast(`Stock added. ${item.name}: ${count(stock, item.unit)}`);
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Add stock: ${item.name}`} onClose={onClose}>
      <form onSubmit={save}>
        <Field label={`How many ${units(2, item.unit)} came in?`} {...numberProps} min={1} step={1} autoFocus required
          value={add} onChange={(e) => setAdd(e.target.value)}
          hint={`${count(item.stock, item.unit)} now${Number(add) > 0 ? `, ${count(item.stock + Number(add), item.unit)} after` : ''}.`} />
        <div className="button-row quick">
          {quick.map((n) => <button key={n} type="button" className="button quiet small" onClick={() => setAdd((v) => String(Number(v || 0) + n))}>+{n}</button>)}
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="button-row"><button className="button" disabled={busy}>Add stock</button></div>
      </form>
    </Dialog>
  );
}
