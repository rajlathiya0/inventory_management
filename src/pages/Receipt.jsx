import { MessageCircle, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, useLoad } from '../api.js';
import { useShop } from '../App.jsx';
import { Choices, Confirm, Dialog, ErrorNote, Loaded, useToast } from '../components/ui.jsx';
import { count, fullDay, money, PAYMENT, receiptNo, time, today, whatsappLink } from '../format.js';

const asText = (sale, shop) => [
  shop.name,
  `Receipt ${receiptNo(sale.id)}, ${fullDay(sale.day)}`,
  '',
  ...sale.lines.map((l) => `${l.name}: ${count(l.qty, l.unit)} x ${money(l.price)} = ${money(l.amount)}`),
  '',
  ...(sale.discount ? [`Discount: ${money(sale.discount)}`] : []),
  `Total: ${money(sale.total)}`,
  sale.paid ? `Paid by ${PAYMENT[sale.payment]}` : 'Not paid yet',
  ...(shop.thanks ? ['', shop.thanks] : []),
].join('\n');

function Paper({ sale, shop }) {
  return (
    <article className="paper">
      <header>
        <h2>{shop.name}</h2>
        {shop.address && <p className="pre">{shop.address}</p>}
        {shop.phone && <p>Phone: {shop.phone}</p>}
        {shop.taxNumber && <p>Tax no: {shop.taxNumber}</p>}
      </header>
      {Boolean(sale.cancelled) && <p className="stamp">Cancelled</p>}
      <dl className="paper-info">
        <div><dt>Receipt</dt><dd>{receiptNo(sale.id)}</dd></div>
        {/* A sale typed in later has no meaningful time, only a date. */}
        <div><dt>Date</dt><dd>{fullDay(sale.day)}{localDay(sale.created_at) === sale.day && `, ${time(sale.created_at)}`}</dd></div>
        {sale.customer_name && <div><dt>Customer</dt><dd>{sale.customer_name}</dd></div>}
      </dl>
      <table>
        <thead><tr><th>Item</th><th className="num">Amount</th></tr></thead>
        <tbody>
          {sale.lines.map((l) => (
            <tr key={l.item_id}><td>{l.name}<small>{count(l.qty, l.unit)} × {money(l.price)}</small></td><td className="num">{money(l.amount)}</td></tr>
          ))}
        </tbody>
        <tfoot>
          {sale.discount > 0 && <><tr><td>Subtotal</td><td className="num">{money(sale.subtotal)}</td></tr><tr><td>Discount</td><td className="num">−{money(sale.discount)}</td></tr></>}
          <tr className="total"><td>Total</td><td className="num">{money(sale.total)}</td></tr>
        </tfoot>
      </table>
      <p>{sale.paid ? `Paid by ${PAYMENT[sale.payment]}` : 'Not paid yet'}</p>
      {shop.thanks && <p className="thanks">{shop.thanks}</p>}
    </article>
  );
}
const localDay = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export default function Receipt() {
  const { id } = useParams();
  const state = useLoad(`/sales/${encodeURIComponent(id)}`);
  const { shop } = useShop();
  const justSaved = useLocation().state?.justSaved;
  const [ask, setAsk] = useState('');
  const [method, setMethod] = useState('cash');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const act = async (path, body, done) => {
    setBusy(true);
    setError('');
    try {
      await api(`/sales/${id}/${path}`, { method: 'POST', body });
      toast(done);
      setAsk('');
      state.reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Loaded state={state}>
      {(sale) => (
        <div className="receipt-page">
          <div className="receipt-side">
            <h1>{justSaved && !sale.cancelled ? 'Sale saved' : `Receipt ${receiptNo(sale.id)}`}</h1>
            <button type="button" className="button" onClick={() => window.print()}><Printer size={18} aria-hidden="true" />Print or save as PDF</button>
            <a className="button quiet" href={whatsappLink(asText(sale, shop), sale.customer_phone)} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true" />Send on WhatsApp</a>
            {!sale.paid && !sale.cancelled && <button type="button" className="button quiet" onClick={() => setAsk('paid')}>Mark as paid</button>}
            <Link className="button quiet" to="/sales/new">Add another sale</Link>
            {!sale.cancelled && <button type="button" className="button plain danger-text" onClick={() => setAsk('cancel')}>Cancel this sale</button>}
            <Link to="/receipts">All receipts</Link>
          </div>
          <Paper sale={sale} shop={shop} />
          {ask === 'cancel' && (
            <Confirm title="Cancel this sale?" action="Cancel this sale" keep="Keep it" busy={busy} error={error} onClose={() => setAsk('')} onConfirm={() => act('cancel', { today: today() }, 'Sale cancelled and stock put back')}>
              The items go back into stock and the sale leaves your figures. The receipt stays, marked as cancelled. This cannot be undone.
            </Confirm>
          )}
          {ask === 'paid' && (
            <Dialog title={`Collect ${money(sale.total)}`} onClose={() => setAsk('')}>
              <Choices label="Paid by" value={method} onChange={setMethod} options={Object.entries(PAYMENT).filter(([k]) => k !== 'later')} />
              <ErrorNote>{error}</ErrorNote>
              <div className="button-row"><button type="button" className="button" disabled={busy} onClick={() => act('paid', { payment: method }, 'Marked as paid')}>Mark as paid</button></div>
            </Dialog>
          )}
        </div>
      )}
    </Loaded>
  );
}
