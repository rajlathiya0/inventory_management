import { Pencil, Search } from 'lucide-react';
import { useState } from 'react';
import { api, useLoad } from '../api.js';
import AddStock from '../components/AddStock.jsx';
import ItemForm from '../components/ItemForm.jsx';
import ItemArt, { stockState } from '../components/ItemArt.jsx';
import { Confirm, Dialog, Loaded, useToast } from '../components/ui.jsx';
import { count, money, today } from '../format.js';

export default function AddItems() {
  const state = useLoad(`/items?today=${today()}`);
  const [find, setFind] = useState('');
  const [editing, setEditing] = useState(null);
  const [stocking, setStocking] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [error, setError] = useState('');
  const toast = useToast();
  const items = state.data ?? [];

  const remove = async () => {
    try {
      await api(`/items/${removing.id}`, { method: 'DELETE' });
      toast(`${removing.name} removed`);
      setRemoving(null);
      state.reload();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="split items-page">
      <section className="panel sticky">
        <h1>Add items</h1>
        <ItemForm onSaved={(name) => { toast(`${name} added`); state.reload(); }} />
      </section>
      <section>
        <Loaded state={state}>
          {() => {
            const shown = items.filter((i) => `${i.name} ${i.category}`.toLowerCase().includes(find.trim().toLowerCase()));
            return items.length ? (
              <>
                <div className="section-head first">
                  <h2>Your items ({items.length})</h2>
                  <label className="search"><Search size={18} aria-hidden="true" /><span className="sr-only">Find an item</span>
                    <input type="search" placeholder="Find an item" value={find} onChange={(e) => setFind(e.target.value)} /></label>
                </div>
                <ul className="panel flush item-list">
                  {shown.map((i) => {
                    const s = stockState(i);
                    return (
                      <li key={i.id}>
                        <ItemArt item={i} size={56} />
                        <div className="grow"><b>{i.name}</b><small>{i.price ? `${money(i.price)} a piece` : 'No price yet'}</small></div>
                        <div className="have"><b>{count(i.stock, i.unit)}</b>{s.key !== 'ok' && <span className={`tag ${s.key}`}>{s.text}</span>}</div>
                        <div className="row-actions">
                          <button type="button" className="button quiet small" onClick={() => setStocking(i)}>Add stock</button>
                          <button type="button" className="icon-button" aria-label={`Edit ${i.name}`} onClick={() => setEditing(i)}><Pencil size={18} /></button>
                        </div>
                      </li>
                    );
                  })}
                  {!shown.length && <li className="hint">No item matches “{find}”.</li>}
                </ul>
              </>
            ) : <div className="panel empty"><h2>Your items will be listed here</h2><p>Start with your best seller. It takes less than a minute.</p></div>;
          }}
        </Loaded>
      </section>

      {stocking && <AddStock item={stocking} onClose={() => setStocking(null)} onDone={state.reload} />}
      {editing && (
        <Dialog title={`Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <ItemForm item={editing} onSaved={() => { toast('Changes saved'); setEditing(null); state.reload(); }}>
            <button type="button" className="button quiet danger-text" onClick={() => { setError(''); setRemoving(editing); setEditing(null); }}>Remove item</button>
          </ItemForm>
        </Dialog>
      )}
      {removing && (
        <Confirm title={`Remove ${removing.name}?`} action="Remove item" error={error} onConfirm={remove} onClose={() => setRemoving(null)}>
          It will leave your item list and can no longer be sold. Old receipts and reports keep it.
        </Confirm>
      )}
    </div>
  );
}
