import { ArrowDownRight, ArrowUpRight, Cookie, HandCoins, Package, Plus, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useLoad } from '../api.js';
import { useShop } from '../App.jsx';
import { categoryColor } from '../colors.js';
import AddStock from '../components/AddStock.jsx';
import { MoneyBars, RankBars, SalesArea, ShareRing } from '../components/Charts.jsx';
import ItemArt, { stockState } from '../components/ItemArt.jsx';
import Stack from '../components/Stack.jsx';
import { Choices, ErrorNote, Loaded, useToast } from '../components/ui.jsx';
import { count, longDay, money, monthOnly, number, roundMoney, shortDay, today, WEEKDAYS } from '../format.js';

const RANGES = [['7', '7 days'], ['30', '30 days'], ['84', '12 weeks']];
const PERIOD = { 7: 'the last 7 days', 30: 'the last 30 days', 84: 'the last 12 weeks' };

const daysText = (n) => (n === null ? 'No sales in 30 days' : n > 90 ? 'More than 90 days' : n === 0 ? 'Less than a day' : `About ${n} ${n === 1 ? 'day' : 'days'}`);
const urgent = (i) => i.stock <= i.low_stock || (i.daysLeft !== null && i.daysLeft <= 5);

const STARTERS = [['Jeera khakhra', 'Khakhra'], ['Methi khakhra', 'Khakhra'], ['Beetroot bhakri', 'Bhakri']].map(([name, category], id) => ({ id, name, category }));

function Start({ reload }) {
  const { shop, setShop } = useShop();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = async () => {
    setBusy(true);
    try {
      await api('/sample', { method: 'POST', body: { today: today() } });
      setShop({ ...shop, sample: true });
      toast('Sample data loaded');
      reload();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <section className="hero start">
      <Stack items={STARTERS} />
      <h1>Add your first item</h1>
      <p>Enter what you sell, the price and how many you have. Then record each sale, and this page fills up with your sales, best sellers and what to stock up.</p>
      <ErrorNote>{error}</ErrorNote>
      <div className="button-row">
        <Link className="button sun" to="/items">Add items</Link>
        <button type="button" className="button ghost" onClick={load} disabled={busy}>{busy ? 'Loading sample data…' : 'Try it with sample data'}</button>
      </div>
    </section>
  );
}

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
};

function Compare({ now, before, day }) {
  if (!before) return null;
  const change = Math.round(((now - before) / before) * 100);
  const Icon = change < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <p className="compare">
      {change !== 0 && <Icon size={20} aria-hidden="true" />}
      {change === 0 ? 'Same as' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than`} 1 to {Number(day.slice(8))} last month
    </p>
  );
}

function Hero({ data, day }) {
  const { best } = data;
  return (
    <section className="hero">
      <div className="hero-text">
        <h1>{greeting()}, Hitesh</h1>
        <p>{longDay(day)}</p>
        <p className="hero-label">Sold in {monthOnly(day.slice(0, 7))} so far</p>
        <strong className="hero-number">{roundMoney(data.month.sales)}</strong>
        <Compare now={data.month.sales} before={data.lastMonthSoFar.sales} day={day} />
        <div className="button-row">
          <Link className="button sun" to="/sales/new"><Plus size={20} aria-hidden="true" />Add a sale</Link>
          <Link className="button ghost" to="/items">Add items</Link>
        </div>
      </div>
      {best.length > 0 && (
        <div className="hero-art">
          <Stack items={best} />
          <p>Best seller: <b>{best[0].name}</b><br />{count(best[0].qty, best[0].unit)} in 30 days</p>
        </div>
      )}
    </section>
  );
}

function Tile({ to, color, Icon, label, value, note }) {
  return (
    <Link to={to} className={`stat ${color}`}>
      <span className="stat-icon"><Icon size={24} aria-hidden="true" /></span>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </Link>
  );
}

function Tiles({ data }) {
  return (
    <div className="stats">
      <Tile to="/receipts" color="sun" Icon={Wallet} label="Sold today" value={roundMoney(data.today.sales)} note={`${data.today.bills} ${data.today.bills === 1 ? 'bill' : 'bills'}`} />
      <Tile to="/report" color="leaf" Icon={Cookie} label="Pieces sold this month" value={number(data.month.pieces)} note="Khakhra and bhakri together" />
      <Tile to="/receipts?show=due" color="pink" Icon={HandCoins} label="To collect" value={roundMoney(data.due.amount)}
        note={data.due.bills ? `${data.due.bills} unpaid ${data.due.bills === 1 ? 'bill' : 'bills'}` : 'Everyone has paid'} />
      <Tile to="/items" color="violet" Icon={Package} label="Stock on the shelf" value={roundMoney(data.stockValue)} note="At your prices" />
    </div>
  );
}

function chartRows(days, range) {
  if (range !== 84) {
    return days.map((d) => ({ label: shortDay(d.day), full: longDay(d.day), value: d.sales, note: `${d.bills} ${d.bills === 1 ? 'bill' : 'bills'}` }));
  }
  return Array.from({ length: 12 }, (_, w) => {
    const week = days.slice(w * 7, w * 7 + 7);
    const bills = week.reduce((n, d) => n + d.bills, 0);
    return {
      label: shortDay(week[0].day), full: `${shortDay(week[0].day)} to ${shortDay(week[6].day)}`,
      value: week.reduce((n, d) => n + d.sales, 0), note: `${bills} bills`,
    };
  });
}

function Charts({ data, range }) {
  const [by, setBy] = useState('qty');
  const rows = useMemo(() => chartRows(data.days, range), [data, range]);
  const top = useMemo(() => [...data.top].sort((a, b) => b[by] - a[by]).slice(0, 6), [data, by]);
  // Monday first, the way a working week reads.
  const week = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WEEKDAYS[d].slice(0, 3), full: `Average ${WEEKDAYS[d]}`, value: data.weekdays[d].average, day: WEEKDAYS[d] }));
  const busiest = week.reduce((a, b) => (b.value > a.value ? b : a));

  if (!data.range.bills) {
    return (
      <div className="panel empty">
        <h2>No sales in {PERIOD[range]}</h2>
        <p>Record a sale and the graphs will show here.</p>
        <Link className="button" to="/sales/new">Add a sale</Link>
      </div>
    );
  }
  return (
    <div className="charts">
      <section className="panel wide">
        <h3>{range === 84 ? 'Sales each week' : 'Sales each day'}</h3>
        <p className="sub">{money(data.range.sales)} from {number(data.range.bills)} {data.range.bills === 1 ? 'bill' : 'bills'} in {PERIOD[range]}</p>
        <SalesArea rows={rows} xTitle={range === 84 ? 'Week starting' : 'Date'} summary={`Sales over ${PERIOD[range]}: ${money(data.range.sales)} in total.`} />
      </section>
      <section className="panel side">
        <h3>Sales by category</h3>
        <p className="sub">{data.categories[0].name} sells the most</p>
        <ShareRing centre={roundMoney(data.range.sales)} title="in total" rows={data.categories.map((c) => ({ name: c.name, value: c.sales, color: categoryColor(c.name) }))} />
      </section>
      <section className="panel half">
        <div className="panel-head">
          <h3>Best sellers</h3>
          <Choices label="Rank best sellers by" hideLabel value={by} onChange={setBy} options={[['qty', 'Quantity'], ['sales', 'Money']]} />
        </div>
        <RankBars valueTitle={by === 'qty' ? 'Quantity sold' : 'Sales'}
          rows={top.map((t) => ({ item: t, value: t[by], color: categoryColor(t.category), text: by === 'qty' ? count(t.qty, t.unit) : roundMoney(t.sales) }))} />
      </section>
      <section className="panel half">
        <h3>Busiest days of the week</h3>
        <p className="sub">{busiest.day} is your best day. Fill the shelf before it.</p>
        <MoneyBars rows={week.map((w) => ({ ...w, strong: w === busiest }))} xTitle="Day of the week" yTitle="Average sales" height={290}
          summary={`Average sales by weekday. ${busiest.day} is highest at ${money(busiest.value)}.`} />
      </section>
    </div>
  );
}

function AllItems({ items, onStock }) {
  const rows = [...items].sort((a, b) => b.sold30 - a.sold30 || a.name.localeCompare(b.name));
  return (
    <ul className="cards">
      {rows.map((i) => {
        const state = stockState(i);
        return (
          <li key={i.id} className="card">
            <div className="card-top">
              <ItemArt item={i} size={72} />
              <div><b>{i.name}</b><small><i style={{ background: categoryColor(i.category) }} />{i.category}</small>{state.key !== 'ok' && <span className={`tag ${state.key}`}>{state.text}</span>}</div>
            </div>
            <dl>
              <div><dt>In stock</dt><dd>{count(i.stock, i.unit)}</dd></div>
              <div><dt>Price</dt><dd>{i.price ? money(i.price) : 'Not set'}</dd></div>
              <div><dt>Warn me at</dt><dd>{count(i.low_stock, i.unit)}</dd></div>
              <div><dt>Will last</dt><dd>{daysText(i.daysLeft)}</dd></div>
            </dl>
            <button type="button" className="button quiet small" aria-label={`Add stock of ${i.name}`} onClick={() => onStock(i)}><Plus size={18} aria-hidden="true" />Add stock</button>
          </li>
        );
      })}
    </ul>
  );
}

export default function Home() {
  const [range, setRange] = useState('30');
  const day = today();
  const state = useLoad(`/dashboard?today=${day}&range=${range}`);
  const [stocking, setStocking] = useState(null);

  return (
    <Loaded state={state}>
      {(data) => {
        if (!data.items.length && !data.top.length) return <Start reload={state.reload} />;
        const low = data.items.filter(urgent).sort((a, b) => (a.daysLeft ?? 99) - (b.daysLeft ?? 99));
        return (
          <>
            <Hero data={data} day={day} />
            <Tiles data={data} />

            <div className="section-head">
              <h2>Running low</h2>
              {low.length > 3 && <Link to="/report">See all {low.length} and what to buy</Link>}
            </div>
            {low.length ? (
              <ul className="low-list">
                {low.slice(0, 3).map((i) => (
                  <li key={i.id} className="panel">
                    <ItemArt item={i} size={64} />
                    <span className="grow"><b>{i.name}</b><small>{i.stock <= 0 ? 'Out of stock' : `${count(i.stock, i.unit)} left`}{i.stock > 0 && i.daysLeft !== null ? `, ${daysText(i.daysLeft).toLowerCase()}` : ''}</small></span>
                    <button type="button" className="button small" aria-label={`Add stock of ${i.name}`} onClick={() => setStocking(i)}>Add stock</button>
                  </li>
                ))}
              </ul>
            ) : <p className="panel">Everything has enough stock.</p>}

            <div className="section-head">
              <h2>How sales are going</h2>
              <Choices label="Show sales for" hideLabel value={range} onChange={setRange} options={RANGES} />
            </div>
            {/* data.days tells which range these numbers belong to, even while a new one loads */}
            <Charts data={data} range={data.days.length} />

            <div className="section-head"><h2>All items</h2><Link to="/items">Add or edit items</Link></div>
            <AllItems items={data.items} onStock={setStocking} />
            {stocking && <AddStock item={stocking} onClose={() => setStocking(null)} onDone={state.reload} />}
          </>
        );
      }}
    </Loaded>
  );
}
