import { Picture } from './ItemArt.jsx';

// Rings of tie-dye dots, the way a bandhani dupatta is patterned.
const DOTS = [[96, 30, 3.2, '#ffb81c'], [112, 36, 2.4, '#ff5c93'], [128, 40, 3.2, '#3fd0dc'], [146, 46, 2.4, '#ffb81c'], [164, 52, 3, '#ff5c93'], [184, 58, 2.2, '#3fd0dc']]
  .flatMap(([radius, n, size, fill], ring) => Array.from({ length: n }, (_, i) => {
    const a = ((i + (ring % 2) / 2) / n) * Math.PI * 2;
    return { x: Math.cos(a) * radius, y: Math.sin(a) * radius, size, fill, key: `${ring}-${i}` };
  }));
const PLACES = [[8, -4, 2.75], [-62, 46, 1.75], [66, 50, 1.55]]; // best seller in front

/** The three best sellers piled up, best in the middle. */
export default function Stack({ items }) {
  return (
    <svg className="stack" viewBox="-190 -190 380 380" aria-hidden="true">
      {DOTS.map((d) => <circle key={d.key} cx={d.x} cy={d.y} r={d.size} fill={d.fill} />)}
      <circle r="84" fill="#fff" fillOpacity=".1" />
      {items.slice(0, 3).map((item, i) => ({ item, place: PLACES[i] })).reverse().map(({ item, place: [x, y, scale] }) => (
        <g key={item.id} transform={`translate(${x} ${y}) scale(${scale})`}>
          <circle r="24" fill="#003c46" /><circle r="22" fill="#fff" />
          <Picture item={item} />
        </g>
      ))}
    </svg>
  );
}
