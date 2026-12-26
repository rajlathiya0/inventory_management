import { ChevronLeft, ChevronRight, Copy, Download, MessageCircle, Printer } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLoad } from '../api.js';
import { useShop } from '../App.jsx';
import AddStock from '../components/AddStock.jsx';
import { MoneyBars } from '../components/Charts.jsx';
import ItemArt from '../components/ItemArt.jsx';
import { Loaded, useToast } from '../components/ui.jsx';
import { addMonths, count, longDay, money, monthName, number, roundMoney, shortMonth, today, whatsappLink } from '../format.js';

const versus = (now, before) => {
  if (!before) return 'Nothing to compare with last month';
  const change = Math.round(((now - before) / before) * 100);
  return change === 0 ? 'Same as the month before' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than the month before`;
};
const lasts = (i) => (i.daysLeft === 0 ? 'runs out today' : `lasts about ${i.daysLeft} ${i.daysLeft === 1 ? 'day' : 'days'}`);

export default function Report() {
  const thisMonth = today().slice(0, 7);
  const [params, setParams] = useSearchParams();
  const asked = params.get('month');
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked ?? '') && asked <= thisMonth ? asked : thisMonth;
  const go = (m) => setParams(m === thisMonth ? {} : { month: m }, { replace: true });
  const state = useLoad(`/report?month=${month}&today=${today()}`);
  const { shop } = useShop();
  const [stocking, setStocking] = useState(null);
  const toast = useToast();

  return (
    <>
      <div className="page-head">
        <div className="month-pick">
          <button type="button" className="icon-button" aria-label="Month before" onClick={() => go(addMonths(month, -1))}><ChevronLeft size={22} /></button>
          <h1>{monthName(month)}</h1>
          <button type="button" className="icon-button" aria-label="Month after" disabled={month === thisMonth} onClick={() => go(addMonths(month, 1))}><ChevronRight size={22} /></button>
        </div>
        <div className="button-row no-print">
          <a className="button quiet" href={`/api/report.csv?month=${month}`} download><Download size={18} aria-hidden="true" />Download for Excel</a>
          <button type="button" className="button quiet" onClick={() => window.print()}><Printer size={18} aria-hidden="true" />Print</button>
        </div>
      </div>
      <Loaded state={state}>
        {(data) => {
          const { totals, previous, bestDay, stockUp, items } = data;
          const list = [`${shop.name}: stock to buy`, '', ...stockUp.map((i) => `${i.name}: ${count(i.toStock, i.unit)}`)].join('\n');
          const copy = async () => {
            try { await navigator.clipboard.writeText(list); toast('List copied'); } catch { toast('Copying is blocked in this browser. Use WhatsApp or print.'); }
          };
          return (
            <>
              <div className="report-top">
                <section className="hero figures" aria-label="Figures for the month">
                  <div className="main-figure"><span className="figure-label">Sold this month</span><strong>{roundMoney(totals.sales)}</strong>
                    <span className="hint">{data.month === thisMonth ? `${shortMonth(addMonths(data.month, -1))} in full was ${roundMoney(previous.sales)}` : versus(totals.sales, previous.sales)}</span></div>
                  <dl>
                    <div><dt>Pieces</dt><dd>{number(totals.pieces)}</dd><dd className="hint">Khakhra and bhakri</dd></div>
                    <div><dt>Bills</dt><dd>{number(totals.bills)}</dd><dd className="hint">{totals.bills ? `${roundMoney(totals.sales / totals.bills)} on average` : 'None'}</dd></div>
                    <div><dt>Best day</dt><dd>{bestDay ? roundMoney(bestDay.sales) : 'None yet'}</dd><dd className="hint">{bestDay && longDay(bestDay.day)}</dd></div>
                  </dl>
                </section>
                <section className="panel">
                  <h2>Sales month by month</h2>
                  <MoneyBars caps height={260} xTitle="Month"
                    rows={data.months.map((m) => ({ label: shortMonth(m.month), full: monthName(m.month), value: m.sales, strong: m.month === data.month }))}
                    summary={`Sales for six months, ending with ${monthName(data.month)} at ${money(totals.sales)}.`} />
                </section>
              </div>

              <section className="panel stock-up">
                <div className="panel-head">
                  <div><h2>Stock up for the next 30 days</h2><p className="sub">From what sold in the last 30 days, plus 10% extra, minus what is on the shelf today.</p></div>
                  {stockUp.length > 0 && (
                    <div className="button-row no-print">
                      <a className="button quiet small" href={whatsappLink(list)} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden="true" />Send list</a>
                      <button type="button" className="button quiet small" onClick={copy}><Copy size={16} aria-hidden="true" />Copy list</button>
                    </div>
                  )}
                </div>
                {stockUp.length ? (
                  <ul className="buy-list">
                    {stockUp.map((i) => (
                      <li key={i.id}>
                        <ItemArt item={i} size={56} />
                        <span className="grow"><b>{i.name}</b><small>{i.stock > 0 ? `${count(i.stock, i.unit)} left, ${lasts(i)}` : 'Out of stock'}</small></span>
                        <span className="buy"><small>Buy or make</small><strong>{count(i.toStock, i.unit)}</strong></span>
                        <button type="button" className="button quiet small no-print" aria-label={`Add stock of ${i.name}`} onClick={() => setStocking(i)}>Add stock</button>
                      </li>
                    ))}
                  </ul>
                ) : <p>You have enough of everything for the next 30 days.</p>}
              </section>

              <div className="section-head"><h2>What sold in {monthName(data.month)}</h2></div>
              {items.length ? (
                <div className="panel flush">
                  <table className="grid-table report-table">
                    <thead><tr><th>Item</th><th className="num">Sold</th><th className="num">Month before</th><th className="num">Sales</th></tr></thead>
                    <tbody>
                      {items.map((i) => (
                        <tr key={i.id}>
                          <th scope="row"><span className="rank-name"><ItemArt item={i} size={36} ring={false} />{i.name}</span></th>
                          <td className="num" data-label="Sold">{count(i.qty, i.unit)}</td>
                          <td className="num" data-label="Month before">{count(i.previousQty, i.unit)}</td>
                          <td className="num" data-label="Sales">{roundMoney(i.sales)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <div className="panel empty"><h3>Nothing was sold in this month</h3></div>}
              {data.notSold.length > 0 && items.length > 0 && (
                <p className="not-sold"><b>Did not sell at all:</b> {data.notSold.map((i) => `${i.name} (${count(i.stock, i.unit)} on the shelf)`).join(', ')}. Try an offer, or make less next time.</p>
              )}
              {stocking && <AddStock item={stocking} suggested={stocking.toStock} onClose={() => setStocking(null)} onDone={state.reload} />}
            </>
          );
        }}
      </Loaded>
    </>
  );
}
