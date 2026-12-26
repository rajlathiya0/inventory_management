import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Label, LabelList, Pie, PieChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { axisMoney, money, roundMoney } from '../format.js';
import ItemArt from './ItemArt.jsx';

const INK = '#4c6470';
const PINK = '#e0165f';
const TEAL = '#0089a0';
const tick = { fill: INK, fontSize: 13 };
// The library's own animation can leave bars undrawn, on paper too, so the reveal is done in CSS.
const motion = { isAnimationActive: false };

function MoneyTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="tip">
      <strong>{money(row.value)}</strong>
      <span>{row.full}</span>
      {row.note && <span>{row.note}</span>}
    </div>
  );
}

/** Rounds the axis up to a number that splits into four clean steps. */
function niceTop(cents) {
  const max = Math.max(cents / 100, 4);
  const size = 10 ** Math.floor(Math.log10(max));
  const step = [1, 1.2, 1.6, 2, 2.4, 3, 4, 6, 8, 10].find((s) => s * size >= max);
  return Math.round(step * size * 100);
}

/** Grid and labelled axes, shared by both money graphs. */
const axes = (rows, xTitle, yTitle, headroom = 1) => {
  const top = niceTop(Math.max(...rows.map((r) => r.value), 0) * headroom);
  return [
    <CartesianGrid key="grid" vertical={false} stroke="#e4ecef" />,
    <XAxis key="x" dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: '#bccbd1' }} interval={rows.length <= 7 ? 0 : 'preserveStartEnd'} minTickGap={14}>
      <Label value={xTitle} position="insideBottom" offset={-16} fill={INK} fontSize={13} />
    </XAxis>,
    <YAxis key="y" width={56} tick={tick} tickLine={false} axisLine={false} domain={[0, top]} ticks={[0, 1, 2, 3, 4].map((n) => (top * n) / 4)} tickFormatter={axisMoney(top)}>
      <Label value={`${yTitle} (€)`} angle={-90} position="insideLeft" offset={-6} style={{ textAnchor: 'middle' }} fill={INK} fontSize={13} />
    </YAxis>,
  ];
};
const margin = { top: 26, right: 12, bottom: 22, left: 14 };

/** Sales over time, with the best day named. rows: [{ label, full, value, note? }] */
export function SalesArea({ rows, xTitle, summary, height = 300 }) {
  const best = rows.reduce((a, b) => (b.value > a.value ? b : a));
  const at = rows.indexOf(best) / Math.max(1, rows.length - 1);
  return (
    <figure className="chart" role="img" aria-label={summary}>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={rows} margin={margin}>
          <defs>
            <linearGradient id="sales-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={PINK} stopOpacity=".32" /><stop offset="1" stopColor={PINK} stopOpacity=".03" />
            </linearGradient>
          </defs>
          {axes(rows, xTitle, 'Sales', 1.05)}
          <Tooltip content={<MoneyTip />} cursor={{ stroke: INK, strokeWidth: 1 }} isAnimationActive={false} />
          <Area dataKey="value" type="monotone" stroke={PINK} strokeWidth={2.5} strokeLinecap="round" fill="url(#sales-fill)"
            activeDot={{ r: 6, fill: PINK, stroke: '#fff', strokeWidth: 2 }} {...motion} />
          {best.value > 0 && (
            <ReferenceDot x={best.label} y={best.value} r={6} fill={PINK} stroke="#fff" strokeWidth={2}>
              <Label value={`Best: ${roundMoney(best.value)}`} position={at < 0.15 ? 'right' : at > 0.85 ? 'left' : 'top'} offset={9} fill="#0b2230" fontSize={13.5} fontWeight={650} />
            </ReferenceDot>
          )}
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Upright money bars; the one marked strong stands out. rows: [{ label, full, value, strong? }] */
export function MoneyBars({ rows, xTitle, yTitle = 'Sales', caps, summary, height = 280 }) {
  return (
    <figure className="chart" role="img" aria-label={summary}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} margin={margin} barCategoryGap="22%">
          {axes(rows, xTitle, yTitle)}
          <Tooltip content={<MoneyTip />} cursor={{ fill: TEAL, fillOpacity: 0.08 }} isAnimationActive={false} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={24} {...motion}>
            {rows.map((r) => <Cell key={r.full} fill={r.strong ? TEAL : '#a5d8df'} />)}
            {caps && <LabelList dataKey="value" position="top" formatter={(v) => (v ? roundMoney(v) : '')} fill="#0b2230" fontSize={12.5} />}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** A ring split into shares, with every part named beside it. rows: [{ name, value, color }] */
export function ShareRing({ rows, centre, title }) {
  const all = rows.reduce((n, r) => n + r.value, 0) || 1;
  return (
    <div className="share">
      <figure className="share-ring" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip isAnimationActive={false} content={({ active, payload }) => (active && payload?.length
              ? <div className="tip"><strong>{money(payload[0].payload.value)}</strong><span>{payload[0].payload.name}</span></div> : null)} />
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={3} {...motion}>
              {rows.map((r) => <Cell key={r.name} fill={r.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <figcaption><strong>{centre}</strong><span>{title}</span></figcaption>
      </figure>
      <ul className="share-list">
        {rows.map((r) => (
          <li key={r.name}><i style={{ background: r.color }} /><span>{r.name}<small>{roundMoney(r.value)}</small></span><b>{Math.round((r.value / all) * 100)}%</b></li>
        ))}
      </ul>
    </div>
  );
}

/** Sideways bars with the picture, name and value written on each. rows: [{ item, value, text, color }] */
export function RankBars({ rows, valueTitle }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <table className="rank">
      <thead><tr><th scope="col">Item</th><th scope="col">{valueTitle}</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.item.id}>
            <th scope="row"><span className="rank-name"><ItemArt item={r.item} size={34} ring={false} />{r.item.name}</span></th>
            <td>
              <span className="rank-line">
                <span className="rank-track"><span className="rank-bar" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} /></span>
                <span className="rank-value">{r.text}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
