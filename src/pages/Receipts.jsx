import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Choices, ErrorNote } from '../components/ui.jsx';
import { fullDay, longDay, money, PAYMENT, receiptNo, today } from '../format.js';

export function StatusTag({ sale }) {
  if (sale.cancelled) return <span className="tag out">Cancelled</span>;
  if (!sale.paid) return <span className="tag low">To collect</span>;
  return <span className="tag">{PAYMENT[sale.payment]}</span>;
}

export default function Receipts() {
  const [params, setParams] = useSearchParams();
  const show = params.get('show') ?? 'all';
  const [find, setFind] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => { setQuery(find.trim()); setPage(0); }, 250);
    return () => clearTimeout(t);
  }, [find]);
  useEffect(() => {
    let current = true;
    setError('');
    api(`/sales?${new URLSearchParams({ show, q: query, page })}`)
      .then((r) => { if (current) setResult((old) => (page && old ? { ...r, sales: [...old.sales, ...r.sales] } : r)); })
      .catch((e) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [show, query, page]);

  const days = [];
  for (const sale of result?.sales ?? []) {
    if (days.at(-1)?.day !== sale.day) days.push({ day: sale.day, sales: [] });
    days.at(-1).sales.push(sale);
  }
  const heading = (day) => (day === today() ? 'Today' : day.slice(0, 4) === today().slice(0, 4) ? longDay(day) : fullDay(day));

  return (
    <div className="narrow">
      <div className="page-head">
        <h1>Receipts</h1>
        <label className="search"><Search size={18} aria-hidden="true" /><span className="sr-only">Find a receipt</span>
          <input type="search" placeholder="Name, item or number" value={find} onChange={(e) => setFind(e.target.value)} /></label>
      </div>
      <Choices label="Show" hideLabel value={show} options={[['all', 'All'], ['due', 'To collect'], ['cancelled', 'Cancelled']]}
        onChange={(next) => { setPage(0); setParams(next === 'all' ? {} : { show: next }, { replace: true }); }} />
      <ErrorNote>{error}</ErrorNote>
      {!result && !error && <p className="loading" role="status">Loading…</p>}
      {result && !days.length && (
        <div className="panel empty">
          <h2>{query ? `Nothing matches “${query}”` : show === 'due' ? 'Everyone has paid' : show === 'cancelled' ? 'No cancelled sales' : 'No receipts yet'}</h2>
          {!query && show === 'all' && <><p>Every sale you save gets a receipt here.</p><Link className="button" to="/sales/new">Add a sale</Link></>}
        </div>
      )}
      {days.map(({ day, sales }) => (
        <section key={day}>
          <h2 className="day-head">{heading(day)}</h2>
          <ul className="panel flush receipt-list">
            {sales.map((s) => (
              <li key={s.id}>
                <Link to={`/receipts/${s.id}`}>
                  <span className="grow"><b>{s.customer_name || receiptNo(s.id)}</b><small>{s.customer_name && `${receiptNo(s.id)}: `}{s.summary}</small></span>
                  <StatusTag sale={s} />
                  <strong className={s.cancelled ? 'struck' : ''}>{money(s.total)}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {result?.more && <button type="button" className="button quiet more" onClick={() => setPage((p) => p + 1)}>Show older receipts</button>}
    </div>
  );
}
