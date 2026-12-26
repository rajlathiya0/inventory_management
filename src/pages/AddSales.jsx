import { Minus, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useLoad } from '../api.js';
import { categoryColor } from '../colors.js';
import ItemArt from '../components/ItemArt.jsx';
import { Choices, ErrorNote, Field, Loaded, numberProps, useToast } from '../components/ui.jsx';
import { count, fromCents, money, number, PAYMENT, toCents, today, units } from '../format.js';

const KEY = 'unsaved-bill';
const newRef = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const blank = () => ({ ref: newRef(), lines: [], discount: '', customerName: '', customerPhone: '', payment: 'cash', day: today() });
// A half-made bill survives a look at another page. It is gone when the tab closes.
const readDraft = () => {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY));
    return draft?.lines?.length ? draft : blank();
  } catch { return blank(); }
};
const keepDraft = (draft) => {
  try {
    if (draft?.lines.length) sessionStorage.setItem(KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(KEY);
  } catch { /* private mode: the bill simply is not kept */ }
};

export default function AddSales() {
  const state = useLoad(`/items?today=${today()}`);
  const [bill, setBill] = useState(readDraft);
  const [find, setFind] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [billSeen, setBillSeen] = useState(false);
  const billRef = useRef();
  const navigate = useNavigate();
  const toast = useToast();
  useEffect(() => { keepDraft(bill); }, [bill]);
  const ready = Boolean(state.data);
  useEffect(() => {
    if (!billRef.current) return undefined;
    // The shortcut to the bill steps aside once the bill itself is on screen.
    const watch = new IntersectionObserver(([entry]) => setBillSeen(entry.isIntersecting), { rootMargin: '0px 0px -160px 0px' });
    watch.observe(billRef.current);
    return () => watch.disconnect();
  }, [ready]);

  const items = state.data ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  // A line keeps its own price only once someone changes it; until then it follows the item's price.
  const listPrice = (item) => (item.price ? fromCents(item.price) : '');
  const lines = bill.lines.filter((l) => byId.has(l.itemId)).map((l) => ({ ...l, price: l.price ?? listPrice(byId.get(l.itemId)) }));
  const subtotal = lines.reduce((n, l) => n + Math.round(toCents(l.price) * Number(l.qty || 0)), 0);
  const discount = toCents(bill.discount);
  const total = subtotal - discount;
  const categories = [...new Set(items.map((i) => i.category))].sort();

  const change = (patch) => setBill((b) => ({ ...b, ...patch }));
  const setLine = (itemId, patch) => setBill((b) => ({ ...b, lines: b.lines.map((l) => (l.itemId === itemId ? { ...l, ...patch } : l)) }));
  const drop = (itemId) => setBill((b) => ({ ...b, lines: b.lines.filter((l) => l.itemId !== itemId) }));
  const bump = (item, direction) => {
    setBill((b) => {
      const line = b.lines.find((l) => l.itemId === item.id);
      const qty = Math.min(item.stock, Number(line?.qty || 0) + direction);
      if (qty <= 0) return { ...b, lines: b.lines.filter((l) => l.itemId !== item.id) };
      if (line) return { ...b, lines: b.lines.map((l) => (l === line ? { ...l, qty: String(qty) } : l)) };
      return { ...b, lines: [...b.lines, { itemId: item.id, qty: String(qty) }] };
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const sale = await api('/sales', {
        method: 'POST',
        body: {
          ...bill, today: today(), discount,
          lines: lines.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), price: toCents(l.price) })),
        },
      });
      keepDraft(null);
      toast('Sale saved');
      navigate(`/receipts/${sale.id}`, { state: { justSaved: true } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
      state.reload();
    }
  };

  return (
    <Loaded state={state}>
      {() => {
        if (!items.length) {
          return <div className="panel empty"><h1>Add your items first</h1><p>Once your khakhra and bhakri are in, you can tap them here to make a bill.</p><Link className="button" to="/items">Add items</Link></div>;
        }
        const shown = items.filter((i) => (!category || i.category === category) && i.name.toLowerCase().includes(find.trim().toLowerCase()))
          .sort((a, b) => (b.stock > 0) - (a.stock > 0) || b.sold30 - a.sold30);
        return (
          <form className="split sale-page" onSubmit={save}>
            <section>
              <div className="page-head">
                <h1>Add sales</h1>
                <label className="search"><Search size={18} aria-hidden="true" /><span className="sr-only">Find an item</span>
                  <input type="search" placeholder="Find an item" value={find} onChange={(e) => setFind(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} /></label>
              </div>
              <Choices label="Category" hideLabel value={category} onChange={setCategory} options={[['', 'All'], ...categories.map((c) => [c, c])]} />
              <ul className="tiles">
                {shown.map((i) => {
                  const line = bill.lines.find((l) => l.itemId === i.id);
                  return (
                    <li key={i.id}>
                      <button type="button" className={line ? 'tile picked' : 'tile'} disabled={i.stock <= 0} style={{ '--cat': categoryColor(i.category) }} onClick={() => bump(i, 1)}>
                        <span className="tile-top"><ItemArt item={i} size={76} />{line && <span className="tile-qty" key={line.qty}>{number(Number(line.qty))}<span className="sr-only"> in the bill</span></span>}</span>
                        <b>{i.name}</b>
                        <span className="tile-foot"><span>{i.price ? money(i.price) : 'No price'}</span><small>{i.stock > 0 ? `${count(i.stock, i.unit)} left` : 'Out of stock'}</small></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {!shown.length && <p className="sub">No item matches. Clear the search or choose another category.</p>}
            </section>

            <section className="panel sticky bill" ref={billRef}>
              <h2>Bill</h2>
              {!lines.length && <p className="sub">Tap the items the customer is buying.</p>}
              <ul className="bill-lines">
                {lines.map((l) => {
                  const item = byId.get(l.itemId);
                  return (
                    <li key={l.itemId}>
                      <div className="bill-name"><ItemArt item={item} size={34} ring={false} /><b>{item.name}</b><span>{money(Math.round(toCents(l.price) * Number(l.qty || 0)))}</span></div>
                      <div className="bill-edit">
                        <div className="stepper">
                          <button type="button" aria-label={`One less ${item.name}`} onClick={() => bump(item, -1)}><Minus size={18} /></button>
                          <input {...numberProps} min={1} max={item.stock} step={1} required aria-label={`Quantity of ${item.name} in ${units(2, item.unit)}`}
                            value={l.qty} onChange={(e) => setLine(l.itemId, { qty: e.target.value })} />
                          <button type="button" aria-label={`One more ${item.name}`} disabled={Number(l.qty) >= item.stock} onClick={() => bump(item, 1)}><Plus size={18} /></button>
                        </div>
                        <span className="times"><span className="unit">{units(Number(l.qty), item.unit)} </span>at €</span>
                        <input className="price" {...numberProps} step="0.01" required aria-label={`Price of ${item.name}`} value={l.price} onChange={(e) => setLine(l.itemId, { price: e.target.value })} />
                        <button type="button" className="icon-button" aria-label={`Take ${item.name} off the bill`} onClick={() => drop(l.itemId)}><Trash2 size={18} /></button>
                      </div>
                      {Number(l.qty) >= item.stock && <p className="hint">{Number(l.qty) > item.stock ? `Only ${count(item.stock, item.unit)} left.` : 'That is all you have left.'}</p>}
                    </li>
                  );
                })}
              </ul>
              {lines.length > 0 && (
                <>
                  <Choices label="Paid by" value={bill.payment} onChange={(payment) => change({ payment })} options={Object.entries(PAYMENT)} />
                  <div className="two">
                    <Field label={`Discount (€)`} {...numberProps} step="0.01" value={bill.discount} onChange={(e) => change({ discount: e.target.value })} />
                    <Field label="Date" type="date" max={today()} required value={bill.day} onChange={(e) => change({ day: e.target.value })} />
                  </div>
                  <div className="two">
                    <Field label={bill.payment === 'later' ? 'Customer name' : 'Customer (optional)'} value={bill.customerName} required={bill.payment === 'later'} maxLength={80} autoComplete="off" onChange={(e) => change({ customerName: e.target.value })} />
                    <Field label="Phone (optional)" type="tel" value={bill.customerPhone} maxLength={30} autoComplete="off" onChange={(e) => change({ customerPhone: e.target.value })} />
                  </div>
                  {total < 0 && <ErrorNote>The discount is more than the bill.</ErrorNote>}
                  <ErrorNote>{error}</ErrorNote>
                  <div className="bill-end">
                  <div className="bill-total"><span>Total</span><strong>{money(Math.max(0, total))}</strong></div>
                  <button className="button sun big" disabled={busy || total < 0}>{busy ? 'Saving…' : 'Save sale and make receipt'}</button>
                  </div>
                </>
              )}
            </section>
            {lines.length > 0 && !billSeen && (
              <button type="button" className="bill-peek" onClick={() => billRef.current.scrollIntoView({ behavior: 'smooth' })}>
                <span>{lines.length} {lines.length === 1 ? 'item' : 'items'}, {money(Math.max(0, total))}</span><b>See the bill</b>
              </button>
            )}
          </form>
        );
      }}
    </Loaded>
  );
}
