import { useId, useState } from 'react';
import { api } from '../api.js';
import { categoryColor } from '../colors.js';
import { fromCents, toCents, today } from '../format.js';
import ItemArt from './ItemArt.jsx';
import { ErrorNote, Field, numberProps } from './ui.jsx';

const CATEGORIES = ['Khakhra', 'Bhakri'];
const blank = { name: '', category: 'Khakhra', price: '', stock: '', lowStock: '20' };

/** Used for both adding and editing. */
export default function ItemForm({ item, onSaved, children }) {
  const group = useId();
  const [form, setForm] = useState(item ? {
    name: item.name, category: item.category, price: item.price ? fromCents(item.price) : '',
    stock: String(item.stock), lowStock: String(item.low_stock),
  } : blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const body = {
      name: form.name, category: form.category, price: toCents(form.price),
      stock: Number(form.stock || 0), stockBefore: item?.stock, lowStock: Number(form.lowStock || 0), day: today(),
    };
    try {
      await api(item ? `/items/${item.id}` : '/items', { method: item ? 'PUT' : 'POST', body });
      if (!item) setForm((f) => ({ ...blank, category: f.category }));
      onSaved(form.name.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="item-form" onSubmit={save}>
      <fieldset className="kinds">
        <legend>Category</legend>
        {CATEGORIES.map((c) => (
          <label key={c} style={{ '--cat': categoryColor(c) }}>
            <input type="radio" name={group} checked={form.category === c} onChange={() => setForm((f) => ({ ...f, category: c }))} />
            {/* The picture changes with the name, so "methi" turns green as it is typed */}
            <span><ItemArt item={{ name: `${form.category === c ? form.name.replace(/khakh?ra|bhakri/gi, '') || 'jeera' : 'jeera'} ${c}`, category: c }} size={54} ring={false} />{c}</span>
          </label>
        ))}
      </fieldset>
      <Field label="Item name" placeholder={form.category === 'Bhakri' ? 'Bajra bhakri' : 'Methi khakhra'} value={form.name} onChange={set('name')} required maxLength={80} autoComplete="off" />
      <div className="two">
        <Field label="Price per piece">
          {(id) => <span className="with-sign"><i aria-hidden="true">€</i><input id={id} {...numberProps} step="0.01" value={form.price} onChange={set('price')} required /></span>}
        </Field>
        <Field label="Pieces you have now" {...numberProps} step={1} value={form.stock} onChange={set('stock')} required />
      </div>
      <Field label="Warn me when this many are left" {...numberProps} step={1} value={form.lowStock} onChange={set('lowStock')} />
      <ErrorNote>{error}</ErrorNote>
      <div className="button-row">
        <button className="button" disabled={busy}>{item ? 'Save changes' : 'Add item'}</button>
        {children}
      </div>
    </form>
  );
}
