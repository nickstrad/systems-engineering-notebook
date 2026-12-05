import { useId } from 'react';
import { Inline } from './Inline';
import type { DiagramBlock, DiagramNode, NodeKind } from './types';

// C4-style diagram drawn as inline SVG. Layout is a plain grid from each
// node's col/row (empty columns/rows are collapsed), so authors control
// placement without a layout engine.

const NODE_W = 220;
const GAP_X = 120;
const GAP_Y = 76;
const MARGIN_X = 36;
const MARGIN_TOP = 52;
const MARGIN_BOTTOM = 32;
const BOUNDARY_PAD = 22;
const BOUNDARY_LABEL = 26;
const LINE_NAME = 17;
const LINE_SMALL = 15;
const PERSON_HEAD = 30;
const CYLINDER_CAP = 9;
const MIN_SVG_WIDTH = 800;

const KIND_LABEL: Record<NodeKind, string> = {
  person: 'Person',
  system: 'System',
  external: 'External system',
  container: 'Container',
  database: 'Database',
  queue: 'Queue',
  component: 'Component',
};

// Greedy word wrap by character count; long unbroken words are left alone.
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

type Laid = {
  node: DiagramNode;
  x: number;
  y: number;
  h: number;
  name: string[];
  tech: string[];
  desc: string[];
};

function measure(node: DiagramNode) {
  const name = wrap(node.label, 24);
  const tech = node.tech ? wrap(`[${node.tech}]`, 28) : [];
  const desc = node.description ? wrap(node.description, 32) : [];
  const head = node.kind === 'person' ? PERSON_HEAD : node.kind === 'database' ? CYLINDER_CAP * 2 : 0;
  const h =
    head + 22 + name.length * LINE_NAME + (tech.length + desc.length) * LINE_SMALL + (desc.length ? 4 : 0);
  return { name, tech, desc, h: Math.max(h, 64) };
}

function layout(nodes: DiagramNode[]) {
  const cols = [...new Set(nodes.map((n) => n.col))].sort((a, b) => a - b);
  const rows = [...new Set(nodes.map((n) => n.row))].sort((a, b) => a - b);
  const sized = nodes.map((node) => ({ node, ...measure(node) }));
  const rowHeight = new Map(
    rows.map((r) => [r, Math.max(...sized.filter((s) => s.node.row === r).map((s) => s.h))]),
  );
  const rowY = new Map<number, number>();
  let y = MARGIN_TOP;
  for (const r of rows) {
    rowY.set(r, y);
    y += rowHeight.get(r)! + GAP_Y;
  }
  const laid = new Map<string, Laid>(
    sized.map((s) => [
      s.node.id,
      {
        ...s,
        x: MARGIN_X + cols.indexOf(s.node.col) * (NODE_W + GAP_X),
        // Vertically centre shorter nodes within their row.
        y: rowY.get(s.node.row)! + (rowHeight.get(s.node.row)! - s.h) / 2,
      },
    ]),
  );
  return {
    laid,
    width: MARGIN_X * 2 + cols.length * NODE_W + (cols.length - 1) * GAP_X,
    height: y - GAP_Y + MARGIN_BOTTOM,
  };
}

// Where a ray leaving `p` (inside the node's box) in direction `d` exits it.
function exitPoint(l: Laid, p: { x: number; y: number }, d: { x: number; y: number }) {
  const cx = l.x + NODE_W / 2;
  const cy = l.y + l.h / 2;
  const tx = d.x ? ((d.x > 0 ? NODE_W / 2 : -NODE_W / 2) - (p.x - cx)) / d.x : Infinity;
  const ty = d.y ? ((d.y > 0 ? l.h / 2 : -l.h / 2) - (p.y - cy)) / d.y : Infinity;
  const t = Math.max(0, Math.min(tx, ty));
  return { x: p.x + d.x * t, y: p.y + d.y * t };
}

function Shape({ l }: { l: Laid }) {
  const { x, y, h, node } = l;
  const w = NODE_W;
  switch (node.kind) {
    case 'database': {
      const e = CYLINDER_CAP;
      return (
        <>
          <path
            className="c4-shape"
            d={`M${x},${y + e} A${w / 2},${e} 0 0 1 ${x + w},${y + e} L${x + w},${y + h - e} A${w / 2},${e} 0 0 1 ${x},${y + h - e} Z`}
          />
          <ellipse className="c4-shape c4-lid" cx={x + w / 2} cy={y + e} rx={w / 2} ry={e} />
        </>
      );
    }
    case 'queue':
      return (
        <>
          <rect className="c4-shape" x={x} y={y} width={w} height={h} rx={h / 3} />
          <path className="c4-line" d={`M${x + 18},${y + 4} V${y + h - 4} M${x + w - 18},${y + 4} V${y + h - 4}`} />
        </>
      );
    default:
      return <rect className="c4-shape" x={x} y={y} width={w} height={h} rx={node.kind === 'person' ? 16 : 6} />;
  }
}

function NodeBox({ l }: { l: Laid }) {
  const cx = l.x + NODE_W / 2;
  const top =
    l.node.kind === 'person' ? PERSON_HEAD : l.node.kind === 'database' ? CYLINDER_CAP * 2 : 0;
  let y = l.y + top + 12;
  const row = (text: string, className: string, lineHeight: number) => {
    y += lineHeight;
    return (
      <text key={`${className}${y}`} className={className} x={cx} y={y - 4} textAnchor="middle">
        {text}
      </text>
    );
  };
  return (
    <g className={`c4-node c4-${l.node.kind}`}>
      <title>{`${KIND_LABEL[l.node.kind]}: ${l.node.label}`}</title>
      <Shape l={l} />
      {l.node.kind === 'person' && (
        <>
          <circle className="c4-icon" cx={cx} cy={l.y + 15} r={8} />
          <path className="c4-icon" d={`M${cx - 15},${l.y + 36} q0,-14 15,-14 q15,0 15,14 Z`} />
        </>
      )}
      {l.name.map((t) => row(t, 'c4-name', LINE_NAME))}
      {l.tech.map((t) => row(t, 'c4-tech', LINE_SMALL))}
      {l.desc.length > 0 && <g transform="translate(0,4)">{l.desc.map((t) => row(t, 'c4-desc', LINE_SMALL))}</g>}
    </g>
  );
}

export function DiagramView({ block }: { block: DiagramBlock }) {
  const markerId = `arrow${useId().replace(/:/g, '')}`;
  const { laid, width, height } = layout(block.nodes);
  const label = (id: string) => laid.get(id)?.node.label ?? id;

  // Edges sharing the same pair of nodes (either direction) fan out so they do not overlap.
  const pairKey = (a: string, b: string) => [a, b].sort().join('\u0000');
  const pairTotals = new Map<string, number>();
  for (const e of block.edges) {
    const key = pairKey(e.from, e.to);
    pairTotals.set(key, (pairTotals.get(key) ?? 0) + 1);
  }
  const pairSeen = new Map<string, number>();

  const edges = block.edges.flatMap((edge, i) => {
    const a = laid.get(edge.from);
    const b = laid.get(edge.to);
    if (!a || !b || a === b) return [];
    const key = pairKey(edge.from, edge.to);
    const n = pairSeen.get(key) ?? 0;
    pairSeen.set(key, n + 1);
    const spread = (n - ((pairTotals.get(key) ?? 1) - 1) / 2) * 26;
    const ca = { x: a.x + NODE_W / 2, y: a.y + a.h / 2 };
    const cb = { x: b.x + NODE_W / 2, y: b.y + b.h / 2 };
    const len = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1;
    // Offset perpendicular to the A->B direction (sign flips for B->A, which separates them).
    const [ox, oy] = [(-(cb.y - ca.y) / len) * spread, ((cb.x - ca.x) / len) * spread];
    const d = { x: cb.x - ca.x, y: cb.y - ca.y };
    const start = exitPoint(a, { x: ca.x + ox, y: ca.y + oy }, d);
    const end = exitPoint(b, { x: cb.x + ox, y: cb.y + oy }, { x: -d.x, y: -d.y });
    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const text = wrap(edge.label, 22);
    const tech = edge.tech ? `[${edge.tech}]` : '';
    return [{ edge, i, start, end, mid, lines: tech ? [...text, tech] : text, techLast: !!tech }];
  });

  const boundaries = (block.boundaries ?? []).flatMap((boundary) => {
    const members = boundary.nodes.map((id) => laid.get(id)).filter((l): l is Laid => !!l);
    if (!members.length) return [];
    const x1 = Math.min(...members.map((l) => l.x)) - BOUNDARY_PAD;
    const x2 = Math.max(...members.map((l) => l.x + NODE_W)) + BOUNDARY_PAD;
    const y1 = Math.min(...members.map((l) => l.y)) - BOUNDARY_PAD - BOUNDARY_LABEL;
    const y2 = Math.max(...members.map((l) => l.y + l.h)) + BOUNDARY_PAD;
    return [{ label: boundary.label, x: x1, y: y1, w: x2 - x1, h: y2 - y1 }];
  });

  const kinds = [...new Set(block.nodes.map((n) => n.kind))];

  return (
    <figure className="diagram">
      <figcaption className="diagram-head">
        <h3>{block.title}</h3>
        <span className="diagram-level">C4 {block.level}</span>
      </figcaption>
      <div className="diagram-scroll" tabIndex={0} role="group" aria-label={`${block.title} diagram`}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ minWidth: Math.min(width, MIN_SVG_WIDTH), maxWidth: width }}
          role="img"
          aria-label={`${block.title}: ${block.nodes.length} elements, ${block.edges.length} relationships. Described in the relationship list below.`}
        >
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="c4-arrow" />
            </marker>
          </defs>
          {boundaries.map((b) => (
            <g key={b.label} className="c4-boundary">
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10} />
              <text x={b.x + 14} y={b.y + 19}>
                {b.label}
              </text>
            </g>
          ))}
          {edges.map(({ edge, i, start, end }) => (
            <line key={i} className="c4-edge" x1={start.x} y1={start.y} x2={end.x} y2={end.y} markerEnd={`url(#${markerId})`} />
          ))}
          {[...laid.values()].map((l) => (
            <NodeBox key={l.node.id} l={l} />
          ))}
          {edges.map(({ edge, i, mid, lines, techLast }) => (
            <text key={i} className="c4-edge-label" x={mid.x} y={mid.y - ((lines.length - 1) * 6.5) + 3.5} textAnchor="middle">
              {lines.map((line, j) => (
                <tspan key={j} x={mid.x} dy={j === 0 ? 0 : 13} className={techLast && j === lines.length - 1 ? 'c4-edge-tech' : undefined}>
                  {line}
                </tspan>
              ))}
            </text>
          ))}
        </svg>
      </div>
      <ul className="diagram-legend" aria-label="Legend">
        {kinds.map((kind) => (
          <li key={kind}>
            <span className={`swatch c4-${kind}`} />
            {KIND_LABEL[kind]}
          </li>
        ))}
      </ul>
      {block.caption && (
        <p className="diagram-caption">
          <Inline text={block.caption} />
        </p>
      )}
      <div className="diagram-relationships">
        <h4>Relationships</h4>
        <ul>
          {block.edges.map((edge, i) => (
            <li key={i}>
              <strong>{label(edge.from)}</strong> → <strong>{label(edge.to)}</strong>: {edge.label}
              {edge.tech && <code>{edge.tech}</code>}
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
