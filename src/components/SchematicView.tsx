import type {
  LedColor,
  NetId,
  SchematicComponentPlacement,
  TargetComponentSpec,
} from '../engine/types';
import { useBoardStore } from '../store/useBoardStore';

const LED_HEX: Record<LedColor, string> = {
  red: '#f43f5e',
  green: '#10b981',
  amber: '#f59e0b',
  cyan: '#06b6d4',
};

function pointsToPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function renderComponentSymbol(
  spec: TargetComponentSpec,
  placement: SchematicComponentPlacement,
  isMatched: boolean,
) {
  const { x, y, orientation } = placement;
  const stroke = isMatched ? '#10b981' : '#e2e8f0';

  if (spec.type === 'resistor') {
    const valLabel = spec.value ? `${spec.value}Ω` : '';
    if (orientation === 'vertical') {
      return (
        <g key={spec.id} transform={`translate(${x}, ${y})`}>
          <path
            d="M 0 -30 L 0 -18 L -7 -14 L 7 -8 L -7 -2 L 7 4 L -7 10 L 7 16 L 0 20 L 0 30"
            fill="none"
            stroke={stroke}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x={14}
            y={-3}
            fill="#cbd5e1"
            fontSize={11}
            fontFamily="var(--font-mono)"
            fontWeight={600}
          >
            {spec.id}
          </text>
          <text x={14} y={11} fill="#f59e0b" fontSize={10} fontFamily="var(--font-mono)">
            {valLabel}
          </text>
        </g>
      );
    }
    return (
      <g key={spec.id} transform={`translate(${x}, ${y})`}>
        <path
          d="M -30 0 L -18 0 L -14 -7 L -8 7 L -2 -7 L 4 7 L 10 -7 L 16 7 L 20 0 L 30 0"
          fill="none"
          stroke={stroke}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text
          x={0}
          y={-13}
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize={11}
          fontFamily="var(--font-mono)"
          fontWeight={600}
        >
          {spec.id} · <tspan fill="#f59e0b">{valLabel}</tspan>
        </text>
      </g>
    );
  }

  if (spec.type === 'led') {
    const color = LED_HEX[spec.color ?? 'red'];
    return (
      <g key={spec.id} transform={`translate(${x}, ${y})`}>
        {/* Lead stubs */}
        <line x1={0} y1={-26} x2={0} y2={-9} stroke={stroke} strokeWidth={1.8} />
        <line x1={0} y1={9} x2={0} y2={26} stroke={stroke} strokeWidth={1.8} />
        {/* Diode triangle pointing downward (anode top -> cathode bottom) */}
        <polygon
          points="-10,-9 10,-9 0,9"
          fill={`${color}33`}
          stroke={color}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        {/* Cathode bar */}
        <line x1={-10} y1={9} x2={10} y2={9} stroke={color} strokeWidth={2.2} />
        {/* Light emission arrows */}
        <path
          d="M 11 -5 L 19 -11 M 15 -11 L 19 -11 L 18 -7"
          fill="none"
          stroke={color}
          strokeWidth={1.2}
          strokeLinecap="round"
        />
        <path
          d="M 13 1 L 21 -5 M 17 -5 L 21 -5 L 20 -1"
          fill="none"
          stroke={color}
          strokeWidth={1.2}
          strokeLinecap="round"
        />
        {/* Polarity markers */}
        <text x={-16} y={-11} fill="#10b981" fontSize={10} fontFamily="var(--font-mono)" fontWeight={700}>
          +
        </text>
        <text x={-16} y={17} fill="#94a3b8" fontSize={10} fontFamily="var(--font-mono)" fontWeight={700}>
          −
        </text>
        <text
          x={25}
          y={4}
          fill="#cbd5e1"
          fontSize={11}
          fontFamily="var(--font-mono)"
          fontWeight={600}
        >
          {spec.id}
        </text>
      </g>
    );
  }

  if (spec.type === 'button') {
    if (orientation === 'vertical') {
      return (
        <g key={spec.id} transform={`translate(${x}, ${y})`}>
          <line x1={0} y1={-30} x2={0} y2={-12} stroke={stroke} strokeWidth={1.8} />
          <line x1={0} y1={12} x2={0} y2={30} stroke={stroke} strokeWidth={1.8} />
          <circle cx={0} cy={-12} r={3} fill="#090b0f" stroke={stroke} strokeWidth={1.6} />
          <circle cx={0} cy={12} r={3} fill="#090b0f" stroke={stroke} strokeWidth={1.6} />
          <line x1={2} y1={-11} x2={12} y2={10} stroke="#38bdf8" strokeWidth={2} strokeLinecap="round" />
          <line x1={8} y1={0} x2={17} y2={0} stroke="#38bdf8" strokeWidth={1.4} />
          <line x1={17} y1={-6} x2={17} y2={6} stroke="#38bdf8" strokeWidth={2} />
          <text x={24} y={4} fill="#cbd5e1" fontSize={11} fontFamily="var(--font-mono)" fontWeight={600}>
            {spec.id}
          </text>
        </g>
      );
    }
    return (
      <g key={spec.id} transform={`translate(${x}, ${y})`}>
        <line x1={-30} y1={0} x2={-12} y2={0} stroke={stroke} strokeWidth={1.8} />
        <line x1={12} y1={0} x2={30} y2={0} stroke={stroke} strokeWidth={1.8} />
        <circle cx={-12} cy={0} r={3} fill="#090b0f" stroke={stroke} strokeWidth={1.6} />
        <circle cx={12} cy={0} r={3} fill="#090b0f" stroke={stroke} strokeWidth={1.6} />
        <line x1={-10} y1={-2} x2={11} y2={-11} stroke="#38bdf8" strokeWidth={2} strokeLinecap="round" />
        <line x1={0} y1={-7} x2={0} y2={-17} stroke="#38bdf8" strokeWidth={1.4} />
        <line x1={-7} y1={-17} x2={7} y2={-17} stroke="#38bdf8" strokeWidth={2} />
        <text
          x={0}
          y={17}
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize={11}
          fontFamily="var(--font-mono)"
          fontWeight={600}
        >
          {spec.id}
        </text>
      </g>
    );
  }

  // NPN Transistor symbol (C top, B left, E bottom)
  return (
    <g key={spec.id} transform={`translate(${x}, ${y})`}>
      <circle cx={-4} cy={0} r={19} fill="#0f1520" stroke={stroke} strokeWidth={1.4} />
      {/* Base lead & vertical bar */}
      <line x1={-26} y1={-4} x2={-10} y2={-4} stroke={stroke} strokeWidth={1.8} />
      <line x1={-10} y1={-13} x2={-10} y2={9} stroke={stroke} strokeWidth={2.4} />
      {/* Collector diagonal + lead */}
      <line x1={-10} y1={-8} x2={0} y2={-16} stroke={stroke} strokeWidth={1.8} />
      <line x1={0} y1={-16} x2={0} y2={-24} stroke={stroke} strokeWidth={1.8} />
      {/* Emitter diagonal + outward arrow + lead */}
      <line x1={-10} y1={4} x2={0} y2={14} stroke={stroke} strokeWidth={1.8} />
      <polygon points="0,14 -7,12 -3,7" fill={stroke} />
      <line x1={0} y1={14} x2={0} y2={24} stroke={stroke} strokeWidth={1.8} />
      {/* Pin labels */}
      <text x={8} y={-14} fill="#38bdf8" fontSize={9.5} fontFamily="var(--font-mono)" fontWeight={700}>
        C
      </text>
      <text x={-28} y={-9} fill="#f59e0b" fontSize={9.5} fontFamily="var(--font-mono)" fontWeight={700}>
        B
      </text>
      <text x={8} y={19} fill="#94a3b8" fontSize={9.5} fontFamily="var(--font-mono)" fontWeight={700}>
        E
      </text>
      <text x={22} y={4} fill="#cbd5e1" fontSize={11} fontFamily="var(--font-mono)" fontWeight={600}>
        {spec.id} (NPN)
      </text>
    </g>
  );
}

export function SchematicView() {
  const circuit = useBoardStore((s) => s.activeCircuit);
  const showNetHint = useBoardStore((s) => s.showNetHint);
  const hintNetId = useBoardStore((s) => s.hintNetId);
  const validation = useBoardStore((s) => s.validation);
  const setHintNetId = useBoardStore((s) => s.setHintNetId);

  const compById = new Map(circuit.components.map((c) => [c.id, c]));

  const getNetStroke = (netId: NetId): string => {
    if (showNetHint && hintNetId === netId) return '#f59e0b';
    if (validation?.valid) return '#10b981';
    if (validation?.matchedNets[netId] && netId !== 'VCC' && netId !== 'GND') {
      return '#10b981';
    }
    if (netId === 'VCC') return '#f87171';
    if (netId === 'GND') return '#64748b';
    return '#94a3b8';
  };

  // Compact BOM summary
  const bomCounts = new Map<string, number>();
  for (const c of circuit.components) {
    const key =
      c.type === 'resistor'
        ? `${c.value}Ω Resistor`
        : c.type === 'led'
          ? 'LED'
          : c.type === 'button'
            ? '4-Pin Button'
            : 'NPN Transistor';
    bomCounts.set(key, (bomCounts.get(key) ?? 0) + 1);
  }

  return (
    <section
      data-panel="schematic"
      className="flex flex-col rounded-lg border border-slate-800/90 bg-[#0c1017]/95 overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              Tier {circuit.tier}
            </span>
            <h2
              data-circuit-title
              className="truncate font-mono text-xs sm:text-sm font-semibold text-slate-100"
            >
              {circuit.title}
            </h2>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-400">{circuit.subtitle}</p>
        </div>

        {/* Required parts BOM badges */}
        <div className="flex flex-wrap items-center gap-1">
          {Array.from(bomCounts.entries()).map(([label, count]) => (
            <span
              key={label}
              className="rounded border border-slate-800 bg-[#090b0f] px-2 py-0.5 font-mono text-[10px] text-slate-300"
            >
              {count}× {label}
            </span>
          ))}
        </div>
      </div>

      {/* Inline SVG Schematic Canvas */}
      <div className="relative flex items-center justify-center bg-[#080b10] px-2 py-2">
        <svg
          viewBox={`0 0 ${circuit.layout.width} ${circuit.layout.height}`}
          className="h-56 w-full max-w-[560px] select-none"
          role="img"
          aria-label={`Schematic for ${circuit.title}`}
        >
          {/* Subtle technical grid */}
          <defs>
            <pattern id="schem-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M 20 0 L 0 0 0 20"
                fill="none"
                stroke="rgba(148,163,184,0.06)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#schem-grid)" />

          {/* Net Wire Traces */}
          {circuit.layout.wires.map((seg, i) => {
            const isHinted = showNetHint && hintNetId === seg.netId;
            const stroke = getNetStroke(seg.netId);
            const d = pointsToPath(seg.points);
            return (
              <g
                key={`${seg.netId}_${i}`}
                className="cursor-pointer"
                onClick={() => setHintNetId(hintNetId === seg.netId ? null : seg.netId)}
              >
                {isHinted && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={7}
                    strokeOpacity={0.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isHinted ? 2.8 : 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Wide invisible hit target for net click inspection */}
                <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
              </g>
            );
          })}

          {/* Node Junction Dots */}
          {circuit.layout.junctions.map((j, idx) => (
            <circle
              key={`j_${idx}`}
              cx={j.x}
              cy={j.y}
              r={3.5}
              fill={getNetStroke(j.netId)}
            />
          ))}

          {/* Schematic Component Symbols */}
          {circuit.layout.components.map((placement) => {
            const spec = compById.get(placement.componentId);
            if (!spec) return null;
            const isMatched = Boolean(validation?.matchedComponentMap[spec.id]);
            return renderComponentSymbol(spec, placement, isMatched);
          })}

          {/* Net Labels (clickable) */}
          {circuit.layout.labels.map((lbl, idx) => {
            const isHinted = showNetHint && hintNetId === lbl.netId;
            const color = isHinted
              ? '#fbbf24'
              : lbl.kind === 'vcc'
                ? '#f87171'
                : lbl.kind === 'gnd'
                  ? '#94a3b8'
                  : '#38bdf8';
            return (
              <g
                key={`lbl_${idx}`}
                className="cursor-pointer"
                onClick={() => setHintNetId(hintNetId === lbl.netId ? null : lbl.netId)}
              >
                <text
                  x={lbl.x}
                  y={lbl.y}
                  fill={color}
                  fontSize={lbl.kind === 'node' ? 10.5 : 11}
                  fontFamily="var(--font-mono)"
                  fontWeight={isHinted ? 700 : 600}
                >
                  {lbl.text}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Net Inspector / Hint Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#0a0d13] px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Nets:
          </span>
          {circuit.nets.map((netId) => {
            const active = showNetHint && hintNetId === netId;
            return (
              <button
                key={netId}
                type="button"
                onClick={() => setHintNetId(active ? null : netId)}
                className={`rounded px-2 py-0.5 font-mono text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/50'
                    : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {netId}
              </button>
            );
          })}
        </div>

        <div className="font-mono text-[11px] text-amber-300/90">
          {showNetHint && hintNetId ? (
            <span>{circuit.netDescriptions[hintNetId] ?? `Inspecting net ${hintNetId}`}</span>
          ) : (
            <span className="text-slate-500">
              Click any net pill or wire to inspect one node at a time
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
