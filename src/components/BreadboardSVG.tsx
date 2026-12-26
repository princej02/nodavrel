import { useMemo, useRef, useState } from 'react';
import {
  ALL_COLUMNS,
  BREADBOARD_ROWS,
  LEFT_COLUMNS,
  RAIL_HOLES,
  RIGHT_COLUMNS,
  buildBreadboardNetlist,
  getButtonFootprint,
  getNpnFootprint,
  parseHoleId,
} from '../engine/netlist';
import type {
  HoleId,
  JumperWire,
  LedColor,
  MainColumn,
  PlacedComponent,
  ResistorValue,
  WireColor,
} from '../engine/types';
import { useBoardStore } from '../store/useBoardStore';

// SVG Coordinate Geometry for 30-row horizontal breadboard
const SVG_W = 940;
const SVG_H = 420;
const MARGIN_X = 56;
const ROW_PITCH = 28.5; // 30 rows across ~855px
const COL_PITCH = 22;

const TOP_POS_Y = 36;
const TOP_NEG_Y = 58;
const MAIN_TOP_Y = 104; // columns a, b, c, d, e
const RAVINE_TOP_Y = MAIN_TOP_Y + 4 * COL_PITCH + 14; // 206
const RAVINE_H = 26;
const MAIN_BOT_Y = RAVINE_TOP_Y + RAVINE_H + 14; // columns f, g, h, i, j -> 246
const BOT_POS_Y = 366;
const BOT_NEG_Y = 388;

export interface Point2D {
  x: number;
  y: number;
}

/** Computes the exact SVG center coordinate (x, y) for any breadboard HoleId. */
function getHoleCoords(hole: HoleId): Point2D | null {
  const parsed = parseHoleId(hole);
  if (!parsed) return null;

  if (parsed.kind === 'main') {
    const x = MARGIN_X + (parsed.row - 1) * ROW_PITCH;
    const leftIdx = LEFT_COLUMNS.indexOf(parsed.col);
    if (leftIdx !== -1) {
      return { x, y: MAIN_TOP_Y + leftIdx * COL_PITCH };
    }
    const rightIdx = RIGHT_COLUMNS.indexOf(parsed.col);
    return { x, y: MAIN_BOT_Y + rightIdx * COL_PITCH };
  }

  // Rail holes: 25 holes grouped in 5 blocks of 5 with subtle gap between blocks
  const blockIdx = Math.floor((parsed.index - 1) / 5);
  const inBlock = (parsed.index - 1) % 5;
  const railStartX = MARGIN_X + ROW_PITCH * 1.1;
  const x = railStartX + (blockIdx * 5.75 + inBlock) * ROW_PITCH;
  const y =
    parsed.railSide === 't'
      ? parsed.polarity === '+'
        ? TOP_POS_Y
        : TOP_NEG_Y
      : parsed.polarity === '+'
        ? BOT_POS_Y
        : BOT_NEG_Y;

  return { x, y };
}

const WIRE_HEX: Record<WireColor, string> = {
  red: '#ef4444',
  black: '#64748b',
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#38bdf8',
  violet: '#a855f7',
};

const LED_HEX: Record<LedColor, string> = {
  red: '#f43f5e',
  green: '#10b981',
  amber: '#f59e0b',
  cyan: '#06b6d4',
};

const RESISTOR_BANDS: Record<ResistorValue, [string, string, string, string]> = {
  '220': ['#ef4444', '#ef4444', '#92400e', '#eab308'], // Red-Red-Brown-Gold
  '1k': ['#92400e', '#0f172a', '#ef4444', '#eab308'], // Brown-Black-Red-Gold
  '10k': ['#92400e', '#0f172a', '#f97316', '#eab308'], // Brown-Black-Orange-Gold
};

/** Computes a smooth quadratic Bézier path between two points with slight deterministic bow. */
function makeWireCurve(p1: Point2D, p2: Point2D, seedIndex: number): string {
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const direction = seedIndex % 2 === 0 ? 1 : -1;
  const bow = Math.min(34, Math.max(12, dist * 0.16)) * direction;
  const cx = mx + nx * bow;
  const cy = my + ny * bow;
  return `M ${p1.x} ${p1.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x} ${p2.y}`;
}

function renderResistorGraphic(
  pA: Point2D,
  pB: Point2D,
  value: ResistorValue,
  label: string | undefined,
  options: {
    selected?: boolean;
    shorted?: boolean;
    valid?: boolean;
    ghost?: boolean;
  } = {},
) {
  const dx = pB.x - pA.x;
  const dy = pB.y - pA.y;
  const dist = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const mx = (pA.x + pB.x) / 2;
  const my = (pA.y + pB.y) / 2;
  const bodyW = Math.min(44, Math.max(24, dist - 14));
  const bodyH = 12;
  const bands = RESISTOR_BANDS[value];
  const opacity = options.ghost ? 0.55 : 1;

  return (
    <g opacity={opacity} pointerEvents={options.ghost ? 'none' : 'auto'}>
      {/* Leads */}
      <line
        x1={pA.x}
        y1={pA.y}
        x2={pB.x}
        y2={pB.y}
        stroke={options.shorted ? '#ef4444' : options.selected ? '#38bdf8' : '#cbd5e1'}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      {/* Lead terminal caps */}
      <circle cx={pA.x} cy={pA.y} r={3.2} fill="#e2e8f0" stroke="#0f172a" strokeWidth={1} />
      <circle cx={pB.x} cy={pB.y} r={3.2} fill="#e2e8f0" stroke="#0f172a" strokeWidth={1} />

      {/* Ceramic axial body */}
      <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
        <rect
          x={-bodyW / 2}
          y={-bodyH / 2}
          width={bodyW}
          height={bodyH}
          rx={4}
          fill="#d6b98c"
          stroke={
            options.shorted
              ? '#ef4444'
              : options.selected
                ? '#38bdf8'
                : options.valid
                  ? '#10b981'
                  : '#574631'
          }
          strokeWidth={options.shorted || options.selected ? 2 : 1.2}
        />
        {/* 4 EIA color bands */}
        {bands.map((bandColor, i) => (
          <rect
            key={i}
            x={-bodyW / 2 + 4 + i * ((bodyW - 10) / 3.4)}
            y={-bodyH / 2 + 1}
            width={3.2}
            height={bodyH - 2}
            fill={bandColor}
          />
        ))}
      </g>

      {/* Upright value pill */}
      <g transform={`translate(${mx}, ${my - 14})`}>
        <rect
          x={-20}
          y={-8}
          width={40}
          height={14}
          rx={3}
          fill="#090b0f"
          fillOpacity={0.9}
          stroke={options.shorted ? '#ef4444' : '#334155'}
          strokeWidth={0.8}
        />
        <text
          x={0}
          y={2}
          textAnchor="middle"
          fill={options.shorted ? '#fca5a5' : '#fbbf24'}
          fontSize={8.5}
          fontFamily="var(--font-mono)"
          fontWeight={600}
        >
          {label ? `${value}Ω` : `${value}Ω`}
        </text>
      </g>
    </g>
  );
}

function renderLedGraphic(
  pAnode: Point2D,
  pCathode: Point2D,
  color: LedColor,
  options: {
    selected?: boolean;
    shorted?: boolean;
    lit?: boolean;
    ghost?: boolean;
  } = {},
) {
  const hex = LED_HEX[color];
  const mx = (pAnode.x + pCathode.x) / 2;
  const my = (pAnode.y + pCathode.y) / 2;
  const opacity = options.ghost ? 0.55 : 1;

  return (
    <g opacity={opacity} pointerEvents={options.ghost ? 'none' : 'auto'}>
      {/* Leads */}
      <line
        x1={pAnode.x}
        y1={pAnode.y}
        x2={mx}
        y2={my}
        stroke="#10b981"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <line
        x1={mx}
        y1={my}
        x2={pCathode.x}
        y2={pCathode.y}
        stroke="#94a3b8"
        strokeWidth={2.2}
        strokeLinecap="round"
      />

      {/* Pin markers (+ Anode vs - Cathode) */}
      <circle cx={pAnode.x} cy={pAnode.y} r={3.4} fill="#10b981" stroke="#090b0f" strokeWidth={1} />
      <circle cx={pCathode.x} cy={pCathode.y} r={3.4} fill="#94a3b8" stroke="#090b0f" strokeWidth={1} />
      <text
        x={pAnode.x}
        y={pAnode.y - 7}
        textAnchor="middle"
        fill="#34d399"
        fontSize={9}
        fontFamily="var(--font-mono)"
        fontWeight={700}
      >
        +
      </text>
      <text
        x={pCathode.x}
        y={pCathode.y - 7}
        textAnchor="middle"
        fill="#cbd5e1"
        fontSize={9}
        fontFamily="var(--font-mono)"
        fontWeight={700}
      >
        −
      </text>

      {/* Lit halo when circuit passes */}
      {options.lit && <circle cx={mx} cy={my} r={19} fill={hex} fillOpacity={0.28} />}

      {/* LED Epoxy Dome */}
      <circle
        cx={mx}
        cy={my}
        r={10.5}
        fill={hex}
        fillOpacity={options.lit ? 0.95 : 0.72}
        stroke={options.shorted ? '#ef4444' : options.selected ? '#38bdf8' : '#e2e8f0'}
        strokeWidth={options.shorted || options.selected ? 2 : 1.2}
      />
      {/* Specular highlight */}
      <circle cx={mx - 3} cy={my - 3} r={2.8} fill="#ffffff" fillOpacity={0.45} />
    </g>
  );
}

function renderButtonGraphic(
  pins: Record<string, HoleId>,
  label: string | undefined,
  options: { selected?: boolean; shorted?: boolean; valid?: boolean; ghost?: boolean } = {},
) {
  const pA1 = pins.a1 ? getHoleCoords(pins.a1) : null;
  const pA2 = pins.a2 ? getHoleCoords(pins.a2) : null;
  const pB1 = pins.b1 ? getHoleCoords(pins.b1) : null;
  const pB2 = pins.b2 ? getHoleCoords(pins.b2) : null;
  if (!pA1 || !pA2 || !pB1 || !pB2) return null;

  const minX = Math.min(pA1.x, pB1.x);
  const maxX = Math.max(pA1.x, pB1.x);
  const minY = Math.min(pA1.y, pA2.y);
  const maxY = Math.max(pA1.y, pA2.y);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const w = maxX - minX + 14;
  const h = maxY - minY + 8;

  return (
    <g opacity={options.ghost ? 0.55 : 1} pointerEvents={options.ghost ? 'none' : 'auto'}>
      {/* Internal metal bridge bars (visualizing a1<->a2 and b1<->b2 across ravine) */}
      <line x1={pA1.x} y1={pA1.y} x2={pA2.x} y2={pA2.y} stroke="#38bdf8" strokeWidth={2} strokeDasharray="3 2" opacity={0.6} />
      <line x1={pB1.x} y1={pB1.y} x2={pB2.x} y2={pB2.y} stroke="#38bdf8" strokeWidth={2} strokeDasharray="3 2" opacity={0.6} />

      {/* 4 corner metallic pins */}
      {[pA1, pA2, pB1, pB2].map((p, idx) => (
        <circle key={idx} cx={p.x} cy={p.y} r={3.6} fill="#cbd5e1" stroke="#090b0f" strokeWidth={1.2} />
      ))}

      {/* Switch body straddling center ravine */}
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={5}
        fill="#1e293b"
        stroke={
          options.shorted
            ? '#ef4444'
            : options.selected
              ? '#38bdf8'
              : options.valid
                ? '#10b981'
                : '#475569'
        }
        strokeWidth={options.shorted || options.selected ? 2 : 1.4}
      />
      {/* Tactile plunger cap */}
      <circle cx={cx} cy={cy} r={12} fill="#0f172a" stroke="#64748b" strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={7.5} fill="#334155" />
      <text
        x={cx}
        y={cy + 3}
        textAnchor="middle"
        fill="#e2e8f0"
        fontSize={8}
        fontFamily="var(--font-mono)"
        fontWeight={700}
      >
        {label ?? 'SW'}
      </text>
    </g>
  );
}

function renderNpnGraphic(
  pins: Record<string, HoleId>,
  label: string | undefined,
  options: { selected?: boolean; shorted?: boolean; valid?: boolean; ghost?: boolean } = {},
) {
  const pC = pins.collector ? getHoleCoords(pins.collector) : null;
  const pB = pins.base ? getHoleCoords(pins.base) : null;
  const pE = pins.emitter ? getHoleCoords(pins.emitter) : null;
  if (!pC || !pB || !pE) return null;

  const minX = Math.min(pC.x, pB.x, pE.x);
  const maxX = Math.max(pC.x, pB.x, pE.x);
  const cx = (minX + maxX) / 2;
  const cy = pB.y;
  const w = maxX - minX + 16;

  return (
    <g opacity={options.ghost ? 0.55 : 1} pointerEvents={options.ghost ? 'none' : 'auto'}>
      {/* TO-92 package body */}
      <path
        d={`M ${cx - w / 2} ${cy + 7} L ${cx - w / 2} ${cy - 8} Q ${cx} ${cy - 22} ${cx + w / 2} ${cy - 8} L ${cx + w / 2} ${cy + 7} Z`}
        fill="#111827"
        stroke={
          options.shorted
            ? '#ef4444'
            : options.selected
              ? '#38bdf8'
              : options.valid
                ? '#10b981'
                : '#64748b'
        }
        strokeWidth={options.shorted || options.selected ? 2 : 1.4}
      />
      <text
        x={cx}
        y={cy - 4}
        textAnchor="middle"
        fill="#e2e8f0"
        fontSize={8}
        fontFamily="var(--font-mono)"
        fontWeight={700}
      >
        {label ?? 'NPN'}
      </text>

      {/* C / B / E Pin markers */}
      {[
        { p: pC, tag: 'C', color: '#38bdf8' },
        { p: pB, tag: 'B', color: '#f59e0b' },
        { p: pE, tag: 'E', color: '#94a3b8' },
      ].map(({ p, tag, color }) => (
        <g key={tag}>
          <circle cx={p.x} cy={p.y} r={3.5} fill={color} stroke="#090b0f" strokeWidth={1} />
          <text
            x={p.x}
            y={p.y + 16}
            textAnchor="middle"
            fill={color}
            fontSize={8.5}
            fontFamily="var(--font-mono)"
            fontWeight={700}
          >
            {tag}
          </text>
        </g>
      ))}
    </g>
  );
}

export function BreadboardSVG() {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [cursorPt, setCursorPt] = useState<Point2D | null>(null);

  const components = useBoardStore((s) => s.components);
  const wires = useBoardStore((s) => s.wires);
  const activeTool = useBoardStore((s) => s.activeTool);
  const wireColor = useBoardStore((s) => s.wireColor);
  const resistorValue = useBoardStore((s) => s.resistorValue);
  const ledColor = useBoardStore((s) => s.ledColor);
  const stampOrientation = useBoardStore((s) => s.stampOrientation);
  const pendingStartHole = useBoardStore((s) => s.pendingStartHole);
  const hoveredHole = useBoardStore((s) => s.hoveredHole);
  const selectedItemId = useBoardStore((s) => s.selectedItemId);
  const validation = useBoardStore((s) => s.validation);
  const showNetHint = useBoardStore((s) => s.showNetHint);
  const hintNetId = useBoardStore((s) => s.hintNetId);

  const setHoveredHole = useBoardStore((s) => s.setHoveredHole);
  const handleHoleClick = useBoardStore((s) => s.handleHoleClick);
  const selectItem = useBoardStore((s) => s.selectItem);
  const deleteItem = useBoardStore((s) => s.deleteItem);

  // Compute live DSU netlist for hover strip highlighting & net hint mapping
  const netlist = useMemo(
    () => buildBreadboardNetlist(components, wires),
    [components, wires],
  );

  const hoveredConnectedHoles = useMemo(() => {
    if (!hoveredHole) return new Set<HoleId>();
    return new Set(netlist.getConnectedHoles(hoveredHole));
  }, [hoveredHole, netlist]);

  const hoveredConnectedWires = useMemo(() => {
    if (!hoveredHole) return new Set<string>();
    return new Set(netlist.getConnectedWireIds(hoveredHole));
  }, [hoveredHole, netlist]);

  const shortedHoleSet = useMemo(
    () => new Set<HoleId>(validation?.shortedHoles ?? []),
    [validation],
  );

  const validHoleSet = useMemo(
    () => new Set<HoleId>(validation?.validHoles ?? []),
    [validation],
  );

  const shortedCompIds = useMemo(() => {
    const set = new Set<string>();
    for (const d of validation?.diagnostics ?? []) {
      if (d.code === 'SHORT_SAME_ROW' || d.code === 'POLARITY_REVERSED') {
        for (const id of d.componentIds ?? []) set.add(id);
      }
    }
    return set;
  }, [validation]);

  const validCompIds = useMemo(
    () => new Set(Object.values(validation?.matchedComponentMap ?? {})),
    [validation],
  );

  // Amber hinted net holes (for VCC, GND, or any user net already matched to hintNetId)
  const hintedNetHoles = useMemo(() => {
    const out = new Set<HoleId>();
    if (!showNetHint || !hintNetId) return out;
    if (hintNetId === 'VCC') {
      for (const h of netlist.getConnectedHoles('t+1')) out.add(h);
      return out;
    }
    if (hintNetId === 'GND') {
      for (const h of netlist.getConnectedHoles('t-1')) out.add(h);
      return out;
    }
    const matchedRoot = validation?.matchedNets[hintNetId];
    if (matchedRoot) {
      // Find a hole belonging to matchedRoot via any placed component or wire
      for (const c of components) {
        for (const h of Object.values(c.pins)) {
          if (netlist.getNetRoot(h) === matchedRoot) {
            for (const ch of netlist.getConnectedHoles(h)) out.add(ch);
            return out;
          }
        }
      }
    }
    return out;
  }, [showNetHint, hintNetId, validation, components, netlist]);

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const local = pt.matrixTransform(ctm.inverse());
    setCursorPt({ x: local.x, y: local.y });
  };

  // Precompute all rail holes & main holes lists
  const railHoleEntries = useMemo(() => {
    const entries: Array<{ id: HoleId; pt: Point2D; polarity: '+' | '-' }> = [];
    for (const side of ['t', 'b'] as const) {
      for (const polarity of ['+', '-'] as const) {
        for (let i = 1; i <= RAIL_HOLES; i++) {
          const id = `${side}${polarity}${i}`;
          const pt = getHoleCoords(id)!;
          entries.push({ id, pt, polarity });
        }
      }
    }
    return entries;
  }, []);

  const mainHoleEntries = useMemo(() => {
    const entries: Array<{ id: HoleId; pt: Point2D; row: number; col: MainColumn }> = [];
    for (let r = 1; r <= BREADBOARD_ROWS; r++) {
      for (const col of ALL_COLUMNS) {
        const id = `${r}${col}`;
        const pt = getHoleCoords(id)!;
        entries.push({ id, pt, row: r, col });
      }
    }
    return entries;
  }, []);

  // Live preview end point (snaps to hovered hole if present, otherwise follows cursor)
  const previewStartPt = pendingStartHole ? getHoleCoords(pendingStartHole) : null;
  const previewEndPt = hoveredHole ? getHoleCoords(hoveredHole) : cursorPt;

  // Stamp preview footprint for button & npn
  const parsedHover = hoveredHole ? parseHoleId(hoveredHole) : null;
  const buttonGhostPins =
    activeTool === 'button' && parsedHover?.kind === 'main'
      ? getButtonFootprint(parsedHover.row)
      : null;
  const npnGhostPins =
    activeTool === 'npn' && parsedHover?.kind === 'main'
      ? getNpnFootprint(parsedHover.row, parsedHover.col, stampOrientation)
      : null;

  return (
    <section
      data-panel="breadboard"
      className="flex flex-col rounded-lg border border-slate-800/90 bg-[#0b0f16]/95 overflow-hidden"
    >
      {/* Breadboard Meta Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-3.5 py-2">
        <div className="flex items-center gap-2.5 font-mono text-xs">
          <span className="text-slate-300 font-semibold">30-Row Breadboard</span>
          <span className="text-slate-600">|</span>
          <span className="text-slate-400">
            Hover:{' '}
            <span className="text-cyan-300" data-hovered-hole>
              {hoveredHole ?? '—'}
            </span>
          </span>
          {pendingStartHole && (
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300 ring-1 ring-amber-500/40">
              Start: {pendingStartHole} → click end hole (Esc to cancel)
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-[10px] text-slate-500">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-cyan-400/80" /> Strip
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Valid
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Hint Net
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Short / Error
          </span>
          <span className="hidden sm:inline text-slate-600">Right-click part/wire to delete</span>
        </div>
      </div>

      {/* Pure Inline SVG Interactive Breadboard */}
      <div className="relative overflow-x-auto bg-[#070a0f] p-3">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="mx-auto block w-full min-w-[760px] max-w-[1040px] select-none"
          onMouseMove={handleSvgMouseMove}
          onMouseLeave={() => {
            setHoveredHole(null);
            setCursorPt(null);
          }}
        >
          {/* Breadboard Chassis */}
          <rect
            x={10}
            y={10}
            width={SVG_W - 20}
            height={SVG_H - 20}
            rx={10}
            fill="#121721"
            stroke="#263042"
            strokeWidth={1.6}
          />

          {/* Top Power Rail Panel */}
          <rect x={24} y={20} width={SVG_W - 48} height={52} rx={5} fill="#0d1119" stroke="#1e2736" strokeWidth={1} />
          <line x1={38} y1={25} x2={SVG_W - 38} y2={25} stroke="#ef4444" strokeWidth={1.5} strokeOpacity={0.7} />
          <line x1={38} y1={67} x2={SVG_W - 38} y2={67} stroke="#3b82f6" strokeWidth={1.5} strokeOpacity={0.7} />
          <text x={32} y={40} fill="#f87171" fontSize={12} fontFamily="var(--font-mono)" fontWeight={700}>
            +
          </text>
          <text x={33} y={62} fill="#60a5fa" fontSize={12} fontFamily="var(--font-mono)" fontWeight={700}>
            −
          </text>
          <text x={SVG_W - 40} y={40} fill="#f87171" fontSize={10} fontFamily="var(--font-mono)">
            VCC
          </text>
          <text x={SVG_W - 40} y={62} fill="#60a5fa" fontSize={10} fontFamily="var(--font-mono)">
            GND
          </text>

          {/* Bottom Power Rail Panel */}
          <rect x={24} y={350} width={SVG_W - 48} height={52} rx={5} fill="#0d1119" stroke="#1e2736" strokeWidth={1} />
          <line x1={38} y1={355} x2={SVG_W - 38} y2={355} stroke="#ef4444" strokeWidth={1.5} strokeOpacity={0.7} />
          <line x1={38} y1={397} x2={SVG_W - 38} y2={397} stroke="#3b82f6" strokeWidth={1.5} strokeOpacity={0.7} />
          <text x={32} y={370} fill="#f87171" fontSize={12} fontFamily="var(--font-mono)" fontWeight={700}>
            +
          </text>
          <text x={33} y={392} fill="#60a5fa" fontSize={12} fontFamily="var(--font-mono)" fontWeight={700}>
            −
          </text>
          <text x={SVG_W - 40} y={370} fill="#f87171" fontSize={10} fontFamily="var(--font-mono)">
            VCC
          </text>
          <text x={SVG_W - 40} y={392} fill="#60a5fa" fontSize={10} fontFamily="var(--font-mono)">
            GND
          </text>

          {/* Main Grid Panel */}
          <rect x={24} y={82} width={SVG_W - 48} height={258} rx={5} fill="#0e131c" stroke="#1e2736" strokeWidth={1} />

          {/* Center DIP Ravine Channel (isolates a-e from f-j) */}
          <rect
            x={36}
            y={RAVINE_TOP_Y}
            width={SVG_W - 72}
            height={RAVINE_H}
            rx={3}
            fill="#070a0f"
            stroke="#1a2230"
            strokeWidth={1}
          />
          <text
            x={SVG_W / 2}
            y={RAVINE_TOP_Y + 16}
            textAnchor="middle"
            fill="#2b3648"
            fontSize={9}
            fontFamily="var(--font-mono)"
            letterSpacing="0.24em"
          >
            CENTER RAVINE — ISOLATED STRIPS (a–e | f–j)
          </text>

          {/* Column Labels a-e and f-j on left & right margins */}
          {LEFT_COLUMNS.map((col, idx) => {
            const y = MAIN_TOP_Y + idx * COL_PITCH + 3.5;
            return (
              <g key={`col_${col}`}>
                <text x={33} y={y} fill="#64748b" fontSize={10} fontFamily="var(--font-mono)">
                  {col}
                </text>
                <text x={SVG_W - 38} y={y} fill="#64748b" fontSize={10} fontFamily="var(--font-mono)">
                  {col}
                </text>
              </g>
            );
          })}
          {RIGHT_COLUMNS.map((col, idx) => {
            const y = MAIN_BOT_Y + idx * COL_PITCH + 3.5;
            return (
              <g key={`col_${col}`}>
                <text x={33} y={y} fill="#64748b" fontSize={10} fontFamily="var(--font-mono)">
                  {col}
                </text>
                <text x={SVG_W - 38} y={y} fill="#64748b" fontSize={10} fontFamily="var(--font-mono)">
                  {col}
                </text>
              </g>
            );
          })}

          {/* Row Numbers (1, 5, 10, 15, 20, 25, 30) & Internal Metal Strip Underlay */}
          {Array.from({ length: BREADBOARD_ROWS }, (_, idx) => {
            const row = idx + 1;
            const x = MARGIN_X + idx * ROW_PITCH;
            const leftHighlighted = hoveredConnectedHoles.has(`${row}a`);
            const rightHighlighted = hoveredConnectedHoles.has(`${row}f`);
            const leftHinted = hintedNetHoles.has(`${row}a`);
            const rightHinted = hintedNetHoles.has(`${row}f`);

            return (
              <g key={`row_meta_${row}`}>
                {/* Left internal metal strip bar (a-e) */}
                <rect
                  x={x - 7}
                  y={MAIN_TOP_Y - 7}
                  width={14}
                  height={4 * COL_PITCH + 14}
                  rx={3}
                  fill={
                    leftHighlighted
                      ? 'rgba(34, 211, 238, 0.16)'
                      : leftHinted
                        ? 'rgba(245, 158, 11, 0.16)'
                        : 'rgba(148, 163, 184, 0.03)'
                  }
                  stroke={
                    leftHighlighted
                      ? 'rgba(34, 211, 238, 0.55)'
                      : leftHinted
                        ? 'rgba(245, 158, 11, 0.55)'
                        : 'transparent'
                  }
                  strokeWidth={1}
                />

                {/* Right internal metal strip bar (f-j) */}
                <rect
                  x={x - 7}
                  y={MAIN_BOT_Y - 7}
                  width={14}
                  height={4 * COL_PITCH + 14}
                  rx={3}
                  fill={
                    rightHighlighted
                      ? 'rgba(34, 211, 238, 0.16)'
                      : rightHinted
                        ? 'rgba(245, 158, 11, 0.16)'
                        : 'rgba(148, 163, 184, 0.03)'
                  }
                  stroke={
                    rightHighlighted
                      ? 'rgba(34, 211, 238, 0.55)'
                      : rightHinted
                        ? 'rgba(245, 158, 11, 0.55)'
                        : 'transparent'
                  }
                  strokeWidth={1}
                />

                {/* Row number ticks every 5 rows + row 1 + row 12 */}
                {(row === 1 || row % 5 === 0) && (
                  <>
                    <text
                      x={x}
                      y={93}
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize={9}
                      fontFamily="var(--font-mono)"
                    >
                      {row}
                    </text>
                    <text
                      x={x}
                      y={336}
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize={9}
                      fontFamily="var(--font-mono)"
                    >
                      {row}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Rail Holes */}
          {railHoleEntries.map(({ id, pt, polarity }) => {
            const isHighlighted = hoveredConnectedHoles.has(id);
            const isShorted = shortedHoleSet.has(id);
            const isHinted = hintedNetHoles.has(id);
            const isPending = pendingStartHole === id;

            const ringStroke = isShorted
              ? '#ef4444'
              : isPending
                ? '#fbbf24'
                : isHighlighted
                  ? '#22d3ee'
                  : isHinted
                    ? '#f59e0b'
                    : polarity === '+'
                      ? '#4c1d24'
                      : '#1e2f4a';

            return (
              <g
                key={id}
                data-hole={id}
                data-highlighted={isHighlighted ? 'true' : 'false'}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredHole(id)}
                onClick={() => handleHoleClick(id)}
              >
                <rect
                  x={pt.x - 4.5}
                  y={pt.y - 4.5}
                  width={9}
                  height={9}
                  rx={2}
                  fill={isShorted ? '#450a0a' : isHighlighted ? '#083344' : '#05070b'}
                  stroke={ringStroke}
                  strokeWidth={isShorted || isHighlighted || isPending || isHinted ? 1.8 : 1}
                />
                <circle cx={pt.x} cy={pt.y} r={1.8} fill={isHighlighted ? '#67e8f9' : '#334155'} />
                {/* Generous invisible hit area */}
                <circle cx={pt.x} cy={pt.y} r={9.5} fill="transparent" />
              </g>
            );
          })}

          {/* Main Grid Holes (30 rows × 10 cols) */}
          {mainHoleEntries.map(({ id, pt }) => {
            const isHighlighted = hoveredConnectedHoles.has(id);
            const isShorted = shortedHoleSet.has(id);
            const isValid = validHoleSet.has(id);
            const isHinted = hintedNetHoles.has(id);
            const isPending = pendingStartHole === id;

            const ringStroke = isShorted
              ? '#ef4444'
              : isPending
                ? '#fbbf24'
                : isHighlighted
                  ? '#22d3ee'
                  : isValid
                    ? '#10b981'
                    : isHinted
                      ? '#f59e0b'
                      : '#2a3446';

            return (
              <g
                key={id}
                data-hole={id}
                data-highlighted={isHighlighted ? 'true' : 'false'}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredHole(id)}
                onClick={() => handleHoleClick(id)}
              >
                {(isShorted || isPending) && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={8}
                    fill={isShorted ? 'rgba(239, 68, 68, 0.25)' : 'rgba(251, 191, 36, 0.22)'}
                  />
                )}
                <rect
                  x={pt.x - 4.5}
                  y={pt.y - 4.5}
                  width={9}
                  height={9}
                  rx={2}
                  fill={
                    isShorted
                      ? '#450a0a'
                      : isHighlighted
                        ? '#083344'
                        : isValid
                          ? '#052e1c'
                          : '#05070b'
                  }
                  stroke={ringStroke}
                  strokeWidth={isShorted || isHighlighted || isPending || isValid || isHinted ? 1.8 : 1}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={1.7}
                  fill={
                    isShorted
                      ? '#f87171'
                      : isHighlighted
                        ? '#67e8f9'
                        : isValid
                          ? '#34d399'
                          : '#334155'
                  }
                />
                {/* Invisible click target */}
                <circle cx={pt.x} cy={pt.y} r={9.5} fill="transparent" />
              </g>
            );
          })}

          {/* Placed Jumper Wires (Quadratic Bézier paths) */}
          {wires.map((wire: JumperWire, idx: number) => {
            const p1 = getHoleCoords(wire.from);
            const p2 = getHoleCoords(wire.to);
            if (!p1 || !p2) return null;
            const d = makeWireCurve(p1, p2, idx);
            const isHighlighted = hoveredConnectedWires.has(wire.id);
            const isSelected = selectedItemId === wire.id;
            const color = WIRE_HEX[wire.color];

            return (
              <g
                key={wire.id}
                data-wire-id={wire.id}
                className={activeTool === 'select' ? 'cursor-pointer' : ''}
                onClick={(e) => {
                  if (activeTool === 'select') {
                    e.stopPropagation();
                    selectItem(wire.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  deleteItem(wire.id);
                }}
              >
                {/* Glow when hovered via strip or selected */}
                {(isHighlighted || isSelected) && (
                  <path
                    d={d}
                    fill="none"
                    stroke={isSelected ? '#38bdf8' : '#22d3ee'}
                    strokeWidth={8}
                    strokeOpacity={0.35}
                    strokeLinecap="round"
                  />
                )}
                {/* Shadow */}
                <path
                  d={d}
                  fill="none"
                  stroke="#020408"
                  strokeWidth={5}
                  strokeOpacity={0.55}
                  strokeLinecap="round"
                  transform="translate(0, 2)"
                />
                {/* Wire Insulation */}
                <path
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
                {/* Pin tips */}
                <circle cx={p1.x} cy={p1.y} r={3} fill="#e2e8f0" stroke={color} strokeWidth={1.4} />
                <circle cx={p2.x} cy={p2.y} r={3} fill="#e2e8f0" stroke={color} strokeWidth={1.4} />
                {/* Hit area for select/right-click */}
                {activeTool === 'select' && (
                  <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                )}
              </g>
            );
          })}

          {/* Placed Components */}
          {components.map((comp: PlacedComponent) => {
            const isSelected = selectedItemId === comp.id;
            const isShorted = shortedCompIds.has(comp.id);
            const isValid = validCompIds.has(comp.id);

            const commonHandlers = {
              onClick: (e: React.MouseEvent) => {
                if (activeTool === 'select') {
                  e.stopPropagation();
                  selectItem(comp.id);
                }
              },
              onContextMenu: (e: React.MouseEvent) => {
                e.preventDefault();
                deleteItem(comp.id);
              },
            };

            if (comp.type === 'resistor') {
              const pA = comp.pins.a ? getHoleCoords(comp.pins.a) : null;
              const pB = comp.pins.b ? getHoleCoords(comp.pins.b) : null;
              if (!pA || !pB) return null;
              return (
                <g
                  key={comp.id}
                  data-component-id={comp.id}
                  className={activeTool === 'select' ? 'cursor-pointer' : ''}
                  {...commonHandlers}
                >
                  {renderResistorGraphic(pA, pB, comp.value ?? '220', comp.label, {
                    selected: isSelected,
                    shorted: isShorted,
                    valid: isValid,
                  })}
                </g>
              );
            }

            if (comp.type === 'led') {
              const pA = comp.pins.anode ? getHoleCoords(comp.pins.anode) : null;
              const pC = comp.pins.cathode ? getHoleCoords(comp.pins.cathode) : null;
              if (!pA || !pC) return null;
              return (
                <g
                  key={comp.id}
                  data-component-id={comp.id}
                  className={activeTool === 'select' ? 'cursor-pointer' : ''}
                  {...commonHandlers}
                >
                  {renderLedGraphic(pA, pC, comp.color ?? 'red', {
                    selected: isSelected,
                    shorted: isShorted,
                    lit: Boolean(validation?.valid),
                  })}
                </g>
              );
            }

            if (comp.type === 'button') {
              return (
                <g
                  key={comp.id}
                  data-component-id={comp.id}
                  className={activeTool === 'select' ? 'cursor-pointer' : ''}
                  {...commonHandlers}
                >
                  {renderButtonGraphic(comp.pins, comp.label, {
                    selected: isSelected,
                    shorted: isShorted,
                    valid: isValid,
                  })}
                </g>
              );
            }

            return (
              <g
                key={comp.id}
                data-component-id={comp.id}
                className={activeTool === 'select' ? 'cursor-pointer' : ''}
                {...commonHandlers}
              >
                {renderNpnGraphic(comp.pins, comp.label, {
                  selected: isSelected,
                  shorted: isShorted,
                  valid: isValid,
                })}
              </g>
            );
          })}

          {/* Live Cursor Preview for 2-Pin Click-to-Connect Placement */}
          {previewStartPt && previewEndPt && (
            <g pointerEvents="none">
              {activeTool === 'wire' && (
                <path
                  d={makeWireCurve(previewStartPt, previewEndPt, wires.length)}
                  fill="none"
                  stroke={WIRE_HEX[wireColor]}
                  strokeWidth={2.8}
                  strokeDasharray="6 4"
                  strokeOpacity={0.85}
                  strokeLinecap="round"
                />
              )}
              {activeTool === 'resistor' &&
                renderResistorGraphic(previewStartPt, previewEndPt, resistorValue, undefined, {
                  ghost: true,
                })}
              {activeTool === 'led' &&
                renderLedGraphic(previewStartPt, previewEndPt, ledColor, {
                  ghost: true,
                })}
            </g>
          )}

          {/* Live Ghost Preview for 4-Pin Button & 3-Pin NPN Stamp Placement */}
          {buttonGhostPins && renderButtonGraphic(buttonGhostPins, 'SW', { ghost: true })}
          {npnGhostPins && renderNpnGraphic(npnGhostPins, 'Q', { ghost: true })}
        </svg>
      </div>
    </section>
  );
}
