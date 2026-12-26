import { categoryColor, flavour } from '../colors.js';

export function stockState(item) {
  if (item.stock <= 0) return { key: 'out', text: 'Out of stock' };
  if (item.stock <= item.low_stock) return { key: 'low', text: 'Low' };
  return { key: 'ok', text: 'In stock' };
}

const shapeOf = ({ name, unit, category }) => {
  const words = `${name} ${category}`;
  if (/chakri|murukku|jalebi/i.test(name)) return 'spiral';
  if (/gathiya|sev|fafda/i.test(name)) return 'sticks';
  if (unit === 'jar' || /pickle|chundo|chhundo|athan/i.test(name)) return 'jar';
  if (/khakh?ra/i.test(name)) return 'khakhra';
  if (/bhakri|rotla|thepla|puri/i.test(name)) return 'bhakri';
  if (/khakh?ra/i.test(words)) return 'khakhra';
  if (/bhakri/i.test(words)) return 'bhakri';
  return 'packet';
};

const SPECKS = [[-9, -7, 3], [4, -12, 2.2], [11, -3, 2.8], [-3, 1, 2], [-13, 5, 2], [7, 7, 3.2], [-5, 12, 2.6], [1, -5, 1.4], [14, 6, 1.5], [-8, -14, 1.5]];
const PRICKS = [-10, -3.4, 3.4, 10].flatMap((x) => [-10, -3.4, 3.4, 10].map((y) => [x, y])).filter(([x, y]) => Math.hypot(x, y) < 14.5);
const SPIRAL = Array.from({ length: 90 }, (_, i) => {
  const angle = i * 0.19;
  const r = 2 + i * 0.205;
  return `${i ? 'L' : 'M'}${(Math.cos(angle) * r).toFixed(1)} ${(Math.sin(angle) * r).toFixed(1)}`;
}).join('');

/** The picture alone, drawn around 0,0 in a circle of radius 22. */
export function Picture({ item }) {
  const [main, dark] = flavour(item.name);
  const shape = shapeOf(item);
  if (shape === 'khakhra') {
    return (
      <g>
        <circle r="22" fill={main} />
        <circle r="18" fill="none" stroke={dark} strokeOpacity=".3" strokeWidth="1.2" />
        {SPECKS.map(([x, y, r]) => <ellipse key={x} cx={x} cy={y} rx={r} ry={r * 0.75} fill={dark} fillOpacity=".62" />)}
        <path d="M-17 -9A19.500 19.500 0 0 1 -6 -18.500" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2.400" strokeLinecap="round" />
      </g>
    );
  }
  if (shape === 'bhakri') {
    return (
      <g>
        <circle r="22" fill={dark} fillOpacity=".55" />
        <circle r="22" fill={main} cy="-1.500" />
        <circle r="17.500" cy="-1.500" fill="#fff" fillOpacity=".28" />
        {PRICKS.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y - 1.5} r="1.500" fill={dark} fillOpacity=".75" />)}
      </g>
    );
  }
  const back = <circle r="22" fill={categoryColor(item.category)} fillOpacity=".14" />;
  if (shape === 'spiral') {
    return <g>{back}<g transform="scale(.86)"><path d={SPIRAL} fill="none" stroke={dark} strokeWidth="5.600" strokeLinecap="round" /><path d={SPIRAL} fill="none" stroke={main} strokeWidth="3.800" strokeLinecap="round" strokeDasharray="1.500 2.600" /></g></g>;
  }
  if (shape === 'sticks') {
    return (
      <g>{back}<g transform="rotate(-32)">
        {[-11, -4, 3, 10].map((y, i) => <rect key={y} x={-14 + (i % 2) * 3} y={y - 2.4} width="26" height="5.200" rx="2.600" fill={i % 2 ? '#ffd23f' : '#ffb300'} stroke="#c97a00" strokeWidth=".9" />)}
      </g></g>
    );
  }
  if (shape === 'jar') {
    return (
      <g>{back}
        <rect x="-11" y="-9" width="22" height="24" rx="5" fill={main} />
        <rect x="-11" y="-1" width="22" height="9" fill="#fff" fillOpacity=".85" />
        <rect x="-9" y="-15" width="18" height="6.500" rx="2" fill={dark} />
      </g>
    );
  }
  return (
    <g>{back}
      <path d="M-11 -15H11L9.500 0L11 15H-11L-9.500 0Z" fill={main} />
      <path d="M-11 -15H11L10.600 -11H-10.600Z" fill={dark} />
      <circle cy="2" r="6" fill="#fff" fillOpacity=".9" /><circle cy="2" r="2.600" fill={dark} />
    </g>
  );
}

/**
 * An item's picture inside a ring that shows how much is left. A full ring means three times
 * the low-stock level or a month of sales, whichever is more.
 */
export default function ItemArt({ item, size = 52, ring = true }) {
  const full = Math.max((item.low_stock ?? 0) * 3, item.sold30 ?? 0, 1);
  const level = Math.max(0, Math.min(1, item.stock / full));
  const around = 2 * Math.PI * 29;
  return (
    <svg className={`art ${ring ? stockState(item).key : ''}`} viewBox={ring ? '-32 -32 64 64' : '-22 -22 44 44'} width={size} height={size} aria-hidden="true">
      {ring && (
        <>
          <circle r="29" className="ring-track" />
          {level > 0 && <circle r="29" className="ring" transform="rotate(-90)" strokeDasharray={`${Math.max(5, level * around)} ${around}`} />}
        </>
      )}
      <Picture item={item} />
    </svg>
  );
}
