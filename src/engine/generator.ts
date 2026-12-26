import { getButtonFootprint, getNpnFootprint } from './netlist';
import { getEffectiveTier, getTopMistake, getWeakestDimension } from './progression';
import type {
  LedColor,
  MistakeCode,
  PracticeMode,
  ResistorValue,
  SchematicLayout,
  SkillDimension,
  SkillProfile,
  TargetCircuit,
} from './types';

/** Deterministic Mulberry32 PRNG */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  const idx = Math.floor(rng() * items.length);
  return items[Math.min(idx, items.length - 1)]!;
}

const LED_COLORS: readonly LedColor[] = ['red', 'green', 'amber', 'cyan'];

export interface TemplateMetadata {
  id: string;
  tier: 1 | 2 | 3 | 4;
  dimensions: SkillDimension[];
  drillsMistakes: MistakeCode[];
  build: (seed: number, rng: () => number) => TargetCircuit;
}

function makeLayoutBase(width = 460, height = 270): SchematicLayout {
  return {
    width,
    height,
    wires: [],
    components: [],
    labels: [],
    junctions: [],
  };
}

// ============================================================================
// TIER 1 TEMPLATES: Series Circuits & Polarity
// ============================================================================

const t1SeriesLedHigh: TemplateMetadata = {
  id: 't1_series_led_high',
  tier: 1,
  dimensions: ['series', 'polarity'],
  drillsMistakes: ['SHORT_SAME_ROW', 'POLARITY_REVERSED', 'RAIL_SWAPPED'],
  build(seed, rng): TargetCircuit {
    const rVal: ResistorValue = pick(rng, ['220', '1k']);
    const ledColor = pick(rng, LED_COLORS);
    const layout = makeLayoutBase(440, 260);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 110, y: 42 }, { x: 220, y: 42 }, { x: 220, y: 66 }] },
      { netId: 'N1', points: [{ x: 220, y: 126 }, { x: 220, y: 152 }] },
      { netId: 'GND', points: [{ x: 220, y: 204 }, { x: 220, y: 228 }, { x: 110, y: 228 }] },
    ];
    layout.components = [
      {
        componentId: 'R1',
        x: 220,
        y: 96,
        orientation: 'vertical',
        terminals: { a: { x: 220, y: 66 }, b: { x: 220, y: 126 } },
      },
      {
        componentId: 'D1',
        x: 220,
        y: 178,
        orientation: 'vertical',
        terminals: { anode: { x: 220, y: 152 }, cathode: { x: 220, y: 204 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V (VCC)', x: 34, y: 46, kind: 'vcc' },
      { netId: 'N1', text: 'N1', x: 244, y: 143, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 64, y: 232, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t1_high`,
      seed,
      title: 'High-Side Current-Limited LED',
      subtitle: `Series ${rVal}Ω resistor feeding ${ledColor} LED to ground`,
      templateId: this.id,
      tier: 1,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N1', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Connects positive rail to R1',
        N1: 'N1: Connects R1 to D1 Anode (+)',
        GND: 'GND (−): Connects D1 Cathode (−) to ground rail',
      },
      components: [
        { id: 'R1', type: 'resistor', value: rVal, nets: { a: 'VCC', b: 'N1' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N1', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_r1', type: 'resistor', value: rVal, pins: { a: '5c', b: '10c' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '10d', cathode: '14d' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+4', to: '5a', color: 'red' },
          { id: 'ref_w2', from: '14a', to: 't-12', color: 'black' },
        ],
      },
    };
  },
};

const t1SeriesLedLow: TemplateMetadata = {
  id: 't1_series_led_low',
  tier: 1,
  dimensions: ['series', 'polarity'],
  drillsMistakes: ['POLARITY_REVERSED', 'RAIL_SWAPPED'],
  build(seed, rng): TargetCircuit {
    const rVal: ResistorValue = pick(rng, ['220', '1k']);
    const ledColor = pick(rng, LED_COLORS);
    const layout = makeLayoutBase(440, 260);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 110, y: 42 }, { x: 220, y: 42 }, { x: 220, y: 68 }] },
      { netId: 'N1', points: [{ x: 220, y: 120 }, { x: 220, y: 144 }] },
      { netId: 'GND', points: [{ x: 220, y: 204 }, { x: 220, y: 228 }, { x: 110, y: 228 }] },
    ];
    layout.components = [
      {
        componentId: 'D1',
        x: 220,
        y: 94,
        orientation: 'vertical',
        terminals: { anode: { x: 220, y: 68 }, cathode: { x: 220, y: 120 } },
      },
      {
        componentId: 'R1',
        x: 220,
        y: 174,
        orientation: 'vertical',
        terminals: { a: { x: 220, y: 144 }, b: { x: 220, y: 204 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V (VCC)', x: 34, y: 46, kind: 'vcc' },
      { netId: 'N1', text: 'N1', x: 244, y: 136, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 64, y: 232, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t1_low`,
      seed,
      title: 'Low-Side Resistor LED',
      subtitle: `LED anode tied to VCC, cathode limited through ${rVal}Ω to GND`,
      templateId: this.id,
      tier: 1,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N1', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Connects positive rail directly to D1 Anode (+)',
        N1: 'N1: Connects D1 Cathode (−) to R1',
        GND: 'GND (−): Connects R1 to ground rail',
      },
      components: [
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'VCC', cathode: 'N1' } },
        { id: 'R1', type: 'resistor', value: rVal, nets: { a: 'N1', b: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '6c', cathode: '10c' } },
          { id: 'ref_r1', type: 'resistor', value: rVal, pins: { a: '10d', b: '15d' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+5', to: '6a', color: 'red' },
          { id: 'ref_w2', from: '15a', to: 't-13', color: 'black' },
        ],
      },
    };
  },
};

const t1SeriesDualResistor: TemplateMetadata = {
  id: 't1_series_dual_resistor',
  tier: 1,
  dimensions: ['series', 'polarity'],
  drillsMistakes: ['SHORT_SAME_ROW', 'NET_MISMATCH'],
  build(seed, rng): TargetCircuit {
    const r1Val: ResistorValue = pick(rng, ['220', '1k']);
    const r2Val: ResistorValue = r1Val === '220' ? '1k' : '220';
    const ledColor = pick(rng, LED_COLORS);
    const layout = makeLayoutBase(460, 260);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 64, y: 66 }, { x: 112, y: 66 }] },
      { netId: 'N1', points: [{ x: 172, y: 66 }, { x: 224, y: 66 }] },
      { netId: 'N2', points: [{ x: 284, y: 66 }, { x: 344, y: 66 }, { x: 344, y: 112 }] },
      { netId: 'GND', points: [{ x: 344, y: 164 }, { x: 344, y: 214 }, { x: 64, y: 214 }] },
    ];
    layout.components = [
      {
        componentId: 'R1',
        x: 142,
        y: 66,
        orientation: 'horizontal',
        terminals: { a: { x: 112, y: 66 }, b: { x: 172, y: 66 } },
      },
      {
        componentId: 'R2',
        x: 254,
        y: 66,
        orientation: 'horizontal',
        terminals: { a: { x: 224, y: 66 }, b: { x: 284, y: 66 } },
      },
      {
        componentId: 'D1',
        x: 344,
        y: 138,
        orientation: 'vertical',
        terminals: { anode: { x: 344, y: 112 }, cathode: { x: 344, y: 164 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 34, y: 70, kind: 'vcc' },
      { netId: 'N1', text: 'N1', x: 198, y: 54, kind: 'node' },
      { netId: 'N2', text: 'N2', x: 314, y: 54, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 34, y: 218, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t1_chain`,
      seed,
      title: 'Two-Stage Series Resistor Chain',
      subtitle: `Cascade ${r1Val}Ω and ${r2Val}Ω across separate strips into D1`,
      templateId: this.id,
      tier: 1,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N1', 'N2', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Connects positive rail to R1',
        N1: 'N1: Intermediate node between R1 and R2',
        N2: 'N2: Connects R2 to D1 Anode (+)',
        GND: 'GND (−): Connects D1 Cathode (−) to ground rail',
      },
      components: [
        { id: 'R1', type: 'resistor', value: r1Val, nets: { a: 'VCC', b: 'N1' } },
        { id: 'R2', type: 'resistor', value: r2Val, nets: { a: 'N1', b: 'N2' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N2', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_r1', type: 'resistor', value: r1Val, pins: { a: '4b', b: '9b' } },
          { id: 'ref_r2', type: 'resistor', value: r2Val, pins: { a: '9d', b: '14d' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '14c', cathode: '18c' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+3', to: '4a', color: 'red' },
          { id: 'ref_w2', from: '18a', to: 't-15', color: 'black' },
        ],
      },
    };
  },
};

// ============================================================================
// TIER 2 TEMPLATES: Voltage Dividers & Parallel Branches
// ============================================================================

const t2LoadedDivider: TemplateMetadata = {
  id: 't2_loaded_divider',
  tier: 2,
  dimensions: ['dividers', 'polarity'],
  drillsMistakes: ['NET_MISMATCH', 'POLARITY_REVERSED', 'RAIL_SWAPPED'],
  build(seed, rng): TargetCircuit {
    const rTop: ResistorValue = pick(rng, ['220', '1k']);
    const rBot: ResistorValue = pick(rng, ['1k', '10k']);
    const ledColor = pick(rng, LED_COLORS);
    const layout = makeLayoutBase(460, 270);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 70, y: 38 }, { x: 185, y: 38 }, { x: 185, y: 58 }] },
      {
        netId: 'N_DIV',
        points: [
          { x: 185, y: 118 },
          { x: 185, y: 146 },
        ],
      },
      {
        netId: 'N_DIV',
        points: [
          { x: 185, y: 132 },
          { x: 310, y: 132 },
          { x: 310, y: 150 },
        ],
      },
      {
        netId: 'GND',
        points: [
          { x: 185, y: 206 },
          { x: 185, y: 232 },
          { x: 70, y: 232 },
        ],
      },
      {
        netId: 'GND',
        points: [
          { x: 310, y: 202 },
          { x: 310, y: 232 },
          { x: 185, y: 232 },
        ],
      },
    ];
    layout.junctions = [
      { netId: 'N_DIV', x: 185, y: 132 },
      { netId: 'GND', x: 185, y: 232 },
    ];
    layout.components = [
      {
        componentId: 'R1',
        x: 185,
        y: 88,
        orientation: 'vertical',
        terminals: { a: { x: 185, y: 58 }, b: { x: 185, y: 118 } },
      },
      {
        componentId: 'R2',
        x: 185,
        y: 176,
        orientation: 'vertical',
        terminals: { a: { x: 185, y: 146 }, b: { x: 185, y: 206 } },
      },
      {
        componentId: 'D1',
        x: 310,
        y: 176,
        orientation: 'vertical',
        terminals: { anode: { x: 310, y: 150 }, cathode: { x: 310, y: 202 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 38, y: 42, kind: 'vcc' },
      { netId: 'N_DIV', text: 'N_DIV', x: 245, y: 122, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 38, y: 236, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t2_div`,
      seed,
      title: 'Loaded Voltage Divider',
      subtitle: `${rTop}Ω / ${rBot}Ω divider node N_DIV feeding D1 to GND`,
      templateId: this.id,
      tier: 2,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_DIV', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds top divider resistor R1',
        N_DIV: 'N_DIV: 3-way junction joining R1, R2, and D1 Anode (+)',
        GND: 'GND (−): Joins R2 and D1 Cathode (−) to ground',
      },
      components: [
        { id: 'R1', type: 'resistor', value: rTop, nets: { a: 'VCC', b: 'N_DIV' } },
        { id: 'R2', type: 'resistor', value: rBot, nets: { a: 'N_DIV', b: 'GND' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_DIV', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_r1', type: 'resistor', value: rTop, pins: { a: '5c', b: '11c' } },
          { id: 'ref_r2', type: 'resistor', value: rBot, pins: { a: '11b', b: '17b' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '11e', cathode: '17e' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+4', to: '5a', color: 'red' },
          { id: 'ref_w2', from: '17a', to: 't-14', color: 'black' },
        ],
      },
    };
  },
};

const t2ParallelLeds: TemplateMetadata = {
  id: 't2_parallel_leds',
  tier: 2,
  dimensions: ['parallel', 'polarity'],
  drillsMistakes: ['POLARITY_REVERSED', 'SHORT_SAME_ROW', 'NET_MISMATCH'],
  build(seed, rng): TargetCircuit {
    const r1Val: ResistorValue = pick(rng, ['220', '1k']);
    const r2Val: ResistorValue = pick(rng, ['220', '1k']);
    const c1 = pick(rng, LED_COLORS);
    const c2 = pick(rng, LED_COLORS.filter((c) => c !== c1));
    const layout = makeLayoutBase(460, 270);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 64, y: 38 }, { x: 312, y: 38 }] },
      { netId: 'VCC', points: [{ x: 168, y: 38 }, { x: 168, y: 60 }] },
      { netId: 'VCC', points: [{ x: 312, y: 38 }, { x: 312, y: 60 }] },
      { netId: 'N_A', points: [{ x: 168, y: 120 }, { x: 168, y: 148 }] },
      { netId: 'N_B', points: [{ x: 312, y: 120 }, { x: 312, y: 148 }] },
      { netId: 'GND', points: [{ x: 168, y: 200 }, { x: 168, y: 232 }] },
      { netId: 'GND', points: [{ x: 312, y: 200 }, { x: 312, y: 232 }] },
      { netId: 'GND', points: [{ x: 64, y: 232 }, { x: 312, y: 232 }] },
    ];
    layout.junctions = [
      { netId: 'VCC', x: 168, y: 38 },
      { netId: 'GND', x: 168, y: 232 },
    ];
    layout.components = [
      {
        componentId: 'R1',
        x: 168,
        y: 90,
        orientation: 'vertical',
        terminals: { a: { x: 168, y: 60 }, b: { x: 168, y: 120 } },
      },
      {
        componentId: 'D1',
        x: 168,
        y: 174,
        orientation: 'vertical',
        terminals: { anode: { x: 168, y: 148 }, cathode: { x: 168, y: 200 } },
      },
      {
        componentId: 'R2',
        x: 312,
        y: 90,
        orientation: 'vertical',
        terminals: { a: { x: 312, y: 60 }, b: { x: 312, y: 120 } },
      },
      {
        componentId: 'D2',
        x: 312,
        y: 174,
        orientation: 'vertical',
        terminals: { anode: { x: 312, y: 148 }, cathode: { x: 312, y: 200 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 34, y: 42, kind: 'vcc' },
      { netId: 'N_A', text: 'N_A', x: 190, y: 138, kind: 'node' },
      { netId: 'N_B', text: 'N_B', x: 334, y: 138, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 34, y: 236, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t2_par`,
      seed,
      title: 'Dual Parallel LED Branches',
      subtitle: `Two independent resistor-LED branches (${r1Val}Ω & ${r2Val}Ω) across rails`,
      templateId: this.id,
      tier: 2,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_A', 'N_B', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds both R1 and R2',
        N_A: 'N_A: Branch 1 node connecting R1 to D1 Anode (+)',
        N_B: 'N_B: Branch 2 node connecting R2 to D2 Anode (+)',
        GND: 'GND (−): Returns both D1 and D2 Cathodes (−) to ground',
      },
      components: [
        { id: 'R1', type: 'resistor', value: r1Val, nets: { a: 'VCC', b: 'N_A' } },
        { id: 'D1', type: 'led', color: c1, nets: { anode: 'N_A', cathode: 'GND' } },
        { id: 'R2', type: 'resistor', value: r2Val, nets: { a: 'VCC', b: 'N_B' } },
        { id: 'D2', type: 'led', color: c2, nets: { anode: 'N_B', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_r1', type: 'resistor', value: r1Val, pins: { a: '4c', b: '9c' } },
          { id: 'ref_d1', type: 'led', color: c1, pins: { anode: '9d', cathode: '13d' } },
          { id: 'ref_r2', type: 'resistor', value: r2Val, pins: { a: '4h', b: '9h' } },
          { id: 'ref_d2', type: 'led', color: c2, pins: { anode: '9g', cathode: '13g' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+3', to: '4a', color: 'red' },
          { id: 'ref_w2', from: 'b+3', to: '4j', color: 'red' },
          { id: 'ref_w3', from: '13a', to: 't-11', color: 'black' },
          { id: 'ref_w4', from: '13j', to: 'b-11', color: 'black' },
        ],
      },
    };
  },
};

const t2ParallelResistorBridge: TemplateMetadata = {
  id: 't2_parallel_resistor_bridge',
  tier: 2,
  dimensions: ['parallel', 'dividers', 'polarity'],
  drillsMistakes: ['SHORT_SAME_ROW', 'NET_MISMATCH'],
  build(seed, rng): TargetCircuit {
    const rLead: ResistorValue = '220';
    const rParA: ResistorValue = '1k';
    const rParB: ResistorValue = pick(rng, ['1k', '10k']);
    const ledColor = pick(rng, LED_COLORS);
    const layout = makeLayoutBase(460, 270);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 56, y: 66 }, { x: 96, y: 66 }] },
      { netId: 'N_SPLIT', points: [{ x: 156, y: 66 }, { x: 204, y: 66 }] },
      { netId: 'N_SPLIT', points: [{ x: 204, y: 40 }, { x: 204, y: 92 }] },
      { netId: 'N_SPLIT', points: [{ x: 204, y: 40 }, { x: 222, y: 40 }] },
      { netId: 'N_SPLIT', points: [{ x: 204, y: 92 }, { x: 222, y: 92 }] },
      { netId: 'N_JOIN', points: [{ x: 282, y: 40 }, { x: 306, y: 40 }, { x: 306, y: 92 }, { x: 282, y: 92 }] },
      { netId: 'N_JOIN', points: [{ x: 306, y: 66 }, { x: 364, y: 66 }, { x: 364, y: 120 }] },
      { netId: 'GND', points: [{ x: 364, y: 172 }, { x: 364, y: 224 }, { x: 56, y: 224 }] },
    ];
    layout.junctions = [
      { netId: 'N_SPLIT', x: 204, y: 66 },
      { netId: 'N_JOIN', x: 306, y: 66 },
    ];
    layout.components = [
      {
        componentId: 'R1',
        x: 126,
        y: 66,
        orientation: 'horizontal',
        terminals: { a: { x: 96, y: 66 }, b: { x: 156, y: 66 } },
      },
      {
        componentId: 'R2',
        x: 252,
        y: 40,
        orientation: 'horizontal',
        terminals: { a: { x: 222, y: 40 }, b: { x: 282, y: 40 } },
      },
      {
        componentId: 'R3',
        x: 252,
        y: 92,
        orientation: 'horizontal',
        terminals: { a: { x: 222, y: 92 }, b: { x: 282, y: 92 } },
      },
      {
        componentId: 'D1',
        x: 364,
        y: 146,
        orientation: 'vertical',
        terminals: { anode: { x: 364, y: 120 }, cathode: { x: 364, y: 172 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 26, y: 70, kind: 'vcc' },
      { netId: 'N_SPLIT', text: 'N_SPLIT', x: 178, y: 112, kind: 'node' },
      { netId: 'N_JOIN', text: 'N_JOIN', x: 320, y: 54, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 26, y: 228, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t2_bridge`,
      seed,
      title: 'Series-Parallel Resistor Network',
      subtitle: `R1 (${rLead}Ω) splits into parallel R2 (${rParA}Ω) || R3 (${rParB}Ω) driving D1`,
      templateId: this.id,
      tier: 2,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_SPLIT', 'N_JOIN', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds series resistor R1',
        N_SPLIT: 'N_SPLIT: Shared input node of parallel resistors R2 and R3',
        N_JOIN: 'N_JOIN: Recombines R2 and R3 into D1 Anode (+)',
        GND: 'GND (−): Returns D1 Cathode (−) to ground rail',
      },
      components: [
        { id: 'R1', type: 'resistor', value: rLead, nets: { a: 'VCC', b: 'N_SPLIT' } },
        { id: 'R2', type: 'resistor', value: rParA, nets: { a: 'N_SPLIT', b: 'N_JOIN' } },
        { id: 'R3', type: 'resistor', value: rParB, nets: { a: 'N_SPLIT', b: 'N_JOIN' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_JOIN', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_r1', type: 'resistor', value: rLead, pins: { a: '4b', b: '10b' } },
          { id: 'ref_r2', type: 'resistor', value: rParA, pins: { a: '10c', b: '16c' } },
          { id: 'ref_r3', type: 'resistor', value: rParB, pins: { a: '10d', b: '16d' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '16e', cathode: '20e' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+3', to: '4a', color: 'red' },
          { id: 'ref_w2', from: '20a', to: 't-16', color: 'black' },
        ],
      },
    };
  },
};

// ============================================================================
// TIER 3 TEMPLATES: Tactile Buttons, Ravine Crossing, Pull-Up & Pull-Down
// ============================================================================

const t3SwitchedLed: TemplateMetadata = {
  id: 't3_switched_led',
  tier: 3,
  dimensions: ['series', 'polarity', 'multipin'],
  drillsMistakes: ['SHORT_SAME_ROW', 'POLARITY_REVERSED'],
  build(seed, rng): TargetCircuit {
    const rVal: ResistorValue = pick(rng, ['220', '1k']);
    const ledColor = pick(rng, LED_COLORS);
    const btn = getButtonFootprint(8)!;
    const layout = makeLayoutBase(460, 260);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 64, y: 66 }, { x: 112, y: 66 }] },
      { netId: 'N_SW', points: [{ x: 172, y: 66 }, { x: 224, y: 66 }] },
      { netId: 'N_LED', points: [{ x: 284, y: 66 }, { x: 344, y: 66 }, { x: 344, y: 112 }] },
      { netId: 'GND', points: [{ x: 344, y: 164 }, { x: 344, y: 214 }, { x: 64, y: 214 }] },
    ];
    layout.components = [
      {
        componentId: 'SW1',
        x: 142,
        y: 66,
        orientation: 'horizontal',
        terminals: { a: { x: 112, y: 66 }, b: { x: 172, y: 66 } },
      },
      {
        componentId: 'R1',
        x: 254,
        y: 66,
        orientation: 'horizontal',
        terminals: { a: { x: 224, y: 66 }, b: { x: 284, y: 66 } },
      },
      {
        componentId: 'D1',
        x: 344,
        y: 138,
        orientation: 'vertical',
        terminals: { anode: { x: 344, y: 112 }, cathode: { x: 344, y: 164 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 34, y: 70, kind: 'vcc' },
      { netId: 'N_SW', text: 'N_SW', x: 196, y: 52, kind: 'node' },
      { netId: 'N_LED', text: 'N_LED', x: 312, y: 52, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 34, y: 218, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t3_sw`,
      seed,
      title: 'Ravine-Bridging Switch & LED',
      subtitle: `4-pin tactile button SW1 straddling center ravine into ${rVal}Ω + D1`,
      templateId: this.id,
      tier: 3,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_SW', 'N_LED', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds one side of SW1',
        N_SW: 'N_SW: Switched output from SW1 into R1',
        N_LED: 'N_LED: Connects R1 to D1 Anode (+)',
        GND: 'GND (−): Returns D1 Cathode (−) to ground',
      },
      components: [
        { id: 'SW1', type: 'button', nets: { a: 'VCC', b: 'N_SW' } },
        { id: 'R1', type: 'resistor', value: rVal, nets: { a: 'N_SW', b: 'N_LED' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_LED', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_sw1', type: 'button', pins: btn },
          { id: 'ref_r1', type: 'resistor', value: rVal, pins: { a: '10g', b: '15g' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '15h', cathode: '19h' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+7', to: '8a', color: 'red' },
          { id: 'ref_w2', from: '19j', to: 'b-16', color: 'black' },
        ],
      },
    };
  },
};

const t3PulldownSwitch: TemplateMetadata = {
  id: 't3_pulldown_switch',
  tier: 3,
  dimensions: ['dividers', 'multipin', 'polarity'],
  drillsMistakes: ['NET_MISMATCH', 'RAIL_SWAPPED', 'SHORT_SAME_ROW'],
  build(seed, rng): TargetCircuit {
    const rLed: ResistorValue = pick(rng, ['220', '1k']);
    const ledColor = pick(rng, LED_COLORS);
    const btn = getButtonFootprint(7)!;
    const layout = makeLayoutBase(460, 270);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 64, y: 38 }, { x: 162, y: 38 }, { x: 162, y: 58 }] },
      { netId: 'N_SIG', points: [{ x: 162, y: 118 }, { x: 162, y: 148 }] },
      { netId: 'N_SIG', points: [{ x: 162, y: 132 }, { x: 224, y: 132 }] },
      { netId: 'N_LED', points: [{ x: 284, y: 132 }, { x: 350, y: 132 }, { x: 350, y: 152 }] },
      { netId: 'GND', points: [{ x: 162, y: 208 }, { x: 162, y: 234 }, { x: 64, y: 234 }] },
      { netId: 'GND', points: [{ x: 350, y: 204 }, { x: 350, y: 234 }, { x: 162, y: 234 }] },
    ];
    layout.junctions = [
      { netId: 'N_SIG', x: 162, y: 132 },
      { netId: 'GND', x: 162, y: 234 },
    ];
    layout.components = [
      {
        componentId: 'SW1',
        x: 162,
        y: 88,
        orientation: 'vertical',
        terminals: { a: { x: 162, y: 58 }, b: { x: 162, y: 118 } },
      },
      {
        componentId: 'R1',
        x: 162,
        y: 178,
        orientation: 'vertical',
        terminals: { a: { x: 162, y: 148 }, b: { x: 162, y: 208 } },
      },
      {
        componentId: 'R2',
        x: 254,
        y: 132,
        orientation: 'horizontal',
        terminals: { a: { x: 224, y: 132 }, b: { x: 284, y: 132 } },
      },
      {
        componentId: 'D1',
        x: 350,
        y: 178,
        orientation: 'vertical',
        terminals: { anode: { x: 350, y: 152 }, cathode: { x: 350, y: 204 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 34, y: 42, kind: 'vcc' },
      { netId: 'N_SIG', text: 'N_SIG', x: 184, y: 122, kind: 'node' },
      { netId: 'N_LED', text: 'N_LED', x: 312, y: 122, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 34, y: 238, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t3_pd`,
      seed,
      title: 'Pull-Down Button Input Stage',
      subtitle: `Active-high tactile switch with 10kΩ pull-down & ${rLed}Ω LED tap`,
      templateId: this.id,
      tier: 3,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_SIG', 'N_LED', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds top terminal of SW1',
        N_SIG: 'N_SIG: Pulled low by 10kΩ R1, tapped by R2 toward D1',
        N_LED: 'N_LED: Connects R2 to D1 Anode (+)',
        GND: 'GND (−): Returns 10kΩ R1 and D1 Cathode (−) to ground',
      },
      components: [
        { id: 'SW1', type: 'button', nets: { a: 'VCC', b: 'N_SIG' } },
        { id: 'R1', type: 'resistor', value: '10k', nets: { a: 'N_SIG', b: 'GND' } },
        { id: 'R2', type: 'resistor', value: rLed, nets: { a: 'N_SIG', b: 'N_LED' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_LED', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_sw1', type: 'button', pins: btn },
          { id: 'ref_r1', type: 'resistor', value: '10k', pins: { a: '9c', b: '14c' } },
          { id: 'ref_r2', type: 'resistor', value: rLed, pins: { a: '9g', b: '14g' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '14h', cathode: '18h' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+6', to: '7a', color: 'red' },
          { id: 'ref_w2', from: '14a', to: 't-12', color: 'black' },
          { id: 'ref_w3', from: '18j', to: 'b-15', color: 'black' },
        ],
      },
    };
  },
};

const t3PullupSwitch: TemplateMetadata = {
  id: 't3_pullup_switch',
  tier: 3,
  dimensions: ['dividers', 'multipin', 'polarity'],
  drillsMistakes: ['RAIL_SWAPPED', 'NET_MISMATCH'],
  build(seed, rng): TargetCircuit {
    const rLed: ResistorValue = pick(rng, ['220', '1k']);
    const ledColor = pick(rng, LED_COLORS);
    const btn = getButtonFootprint(11)!;
    const layout = makeLayoutBase(460, 270);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 64, y: 38 }, { x: 162, y: 38 }, { x: 162, y: 58 }] },
      { netId: 'N_SIG', points: [{ x: 162, y: 118 }, { x: 162, y: 148 }] },
      { netId: 'N_SIG', points: [{ x: 162, y: 132 }, { x: 224, y: 132 }] },
      { netId: 'N_LED', points: [{ x: 284, y: 132 }, { x: 350, y: 132 }, { x: 350, y: 152 }] },
      { netId: 'GND', points: [{ x: 162, y: 208 }, { x: 162, y: 234 }, { x: 64, y: 234 }] },
      { netId: 'GND', points: [{ x: 350, y: 204 }, { x: 350, y: 234 }, { x: 162, y: 234 }] },
    ];
    layout.junctions = [
      { netId: 'N_SIG', x: 162, y: 132 },
      { netId: 'GND', x: 162, y: 234 },
    ];
    layout.components = [
      {
        componentId: 'R1',
        x: 162,
        y: 88,
        orientation: 'vertical',
        terminals: { a: { x: 162, y: 58 }, b: { x: 162, y: 118 } },
      },
      {
        componentId: 'SW1',
        x: 162,
        y: 178,
        orientation: 'vertical',
        terminals: { a: { x: 162, y: 148 }, b: { x: 162, y: 208 } },
      },
      {
        componentId: 'R2',
        x: 254,
        y: 132,
        orientation: 'horizontal',
        terminals: { a: { x: 224, y: 132 }, b: { x: 284, y: 132 } },
      },
      {
        componentId: 'D1',
        x: 350,
        y: 178,
        orientation: 'vertical',
        terminals: { anode: { x: 350, y: 152 }, cathode: { x: 350, y: 204 } },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 34, y: 42, kind: 'vcc' },
      { netId: 'N_SIG', text: 'N_SIG', x: 184, y: 122, kind: 'node' },
      { netId: 'N_LED', text: 'N_LED', x: 312, y: 122, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 34, y: 238, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t3_pu`,
      seed,
      title: 'Pull-Up Switch Logic Stage',
      subtitle: `10kΩ pull-up resistor with active-low tactile switch & ${rLed}Ω LED monitor`,
      templateId: this.id,
      tier: 3,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_SIG', 'N_LED', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds 10kΩ pull-up resistor R1',
        N_SIG: 'N_SIG: Active-low node connecting R1, SW1, and R2',
        N_LED: 'N_LED: Connects R2 to D1 Anode (+)',
        GND: 'GND (−): Returns SW1 and D1 Cathode (−) to ground',
      },
      components: [
        { id: 'R1', type: 'resistor', value: '10k', nets: { a: 'VCC', b: 'N_SIG' } },
        { id: 'SW1', type: 'button', nets: { a: 'N_SIG', b: 'GND' } },
        { id: 'R2', type: 'resistor', value: rLed, nets: { a: 'N_SIG', b: 'N_LED' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_LED', cathode: 'GND' } },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_r1', type: 'resistor', value: '10k', pins: { a: '5c', b: '11c' } },
          { id: 'ref_sw1', type: 'button', pins: btn },
          { id: 'ref_r2', type: 'resistor', value: rLed, pins: { a: '11g', b: '16g' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '16h', cathode: '20h' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+4', to: '5a', color: 'red' },
          { id: 'ref_w2', from: '13a', to: 't-11', color: 'black' },
          { id: 'ref_w3', from: '20j', to: 'b-16', color: 'black' },
        ],
      },
    };
  },
};

// ============================================================================
// TIER 4 TEMPLATES: NPN Transistor Switches & Multi-Stage Drivers
// ============================================================================

const t4NpnLedDriver: TemplateMetadata = {
  id: 't4_npn_led_driver',
  tier: 4,
  dimensions: ['multipin', 'polarity', 'series'],
  drillsMistakes: ['POLARITY_REVERSED', 'SHORT_SAME_ROW', 'NET_MISMATCH'],
  build(seed, rng): TargetCircuit {
    const rLoad: ResistorValue = pick(rng, ['220', '1k']);
    const ledColor = pick(rng, LED_COLORS);
    const q1 = getNpnFootprint(14, 'd', 0);
    const layout = makeLayoutBase(470, 290);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 56, y: 34 }, { x: 332, y: 34 }] },
      { netId: 'VCC', points: [{ x: 140, y: 34 }, { x: 140, y: 176 }, { x: 158, y: 176 }] },
      { netId: 'VCC', points: [{ x: 332, y: 34 }, { x: 332, y: 50 }] },
      { netId: 'N_LED', points: [{ x: 332, y: 104 }, { x: 332, y: 114 }] },
      { netId: 'N_COL', points: [{ x: 332, y: 152 }, { x: 332, y: 156 }] },
      { netId: 'N_BASE', points: [{ x: 218, y: 176 }, { x: 306, y: 176 }] },
      { netId: 'GND', points: [{ x: 332, y: 204 }, { x: 332, y: 256 }, { x: 56, y: 256 }] },
    ];
    layout.junctions = [{ netId: 'VCC', x: 140, y: 34 }];
    layout.components = [
      {
        componentId: 'R1',
        x: 188,
        y: 176,
        orientation: 'horizontal',
        terminals: { a: { x: 158, y: 176 }, b: { x: 218, y: 176 } },
      },
      {
        componentId: 'R2',
        x: 332,
        y: 77,
        orientation: 'vertical',
        terminals: { a: { x: 332, y: 50 }, b: { x: 332, y: 104 } },
      },
      {
        componentId: 'D1',
        x: 332,
        y: 133,
        orientation: 'vertical',
        terminals: { anode: { x: 332, y: 114 }, cathode: { x: 332, y: 152 } },
      },
      {
        componentId: 'Q1',
        x: 332,
        y: 180,
        orientation: 'vertical',
        terminals: {
          collector: { x: 332, y: 156 },
          base: { x: 306, y: 176 },
          emitter: { x: 332, y: 204 },
        },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 24, y: 38, kind: 'vcc' },
      { netId: 'N_BASE', text: 'N_BASE', x: 248, y: 164, kind: 'node' },
      { netId: 'N_LED', text: 'N_LED', x: 362, y: 112, kind: 'node' },
      { netId: 'N_COL', text: 'N_COL', x: 362, y: 158, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 24, y: 260, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t4_npn`,
      seed,
      title: 'NPN Low-Side LED Driver',
      subtitle: `10kΩ base bias driving Q1 (C-B-E) switching ${rLoad}Ω + D1`,
      templateId: this.id,
      tier: 4,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_BASE', 'N_LED', 'N_COL', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Supplies R1 (10kΩ base resistor) and R2 (collector load)',
        N_BASE: 'N_BASE: Connects 10kΩ R1 to Q1 Base',
        N_LED: 'N_LED: Connects R2 to D1 Anode (+)',
        N_COL: 'N_COL: Connects D1 Cathode (−) to Q1 Collector',
        GND: 'GND (−): Ties Q1 Emitter to ground rail',
      },
      components: [
        { id: 'R1', type: 'resistor', value: '10k', nets: { a: 'VCC', b: 'N_BASE' } },
        { id: 'R2', type: 'resistor', value: rLoad, nets: { a: 'VCC', b: 'N_LED' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_LED', cathode: 'N_COL' } },
        {
          id: 'Q1',
          type: 'npn',
          nets: { collector: 'N_COL', base: 'N_BASE', emitter: 'GND' },
        },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_q1', type: 'npn', orientation: 0, pins: q1 },
          { id: 'ref_r1', type: 'resistor', value: '10k', pins: { a: '9b', b: '15b' } },
          { id: 'ref_r2', type: 'resistor', value: rLoad, pins: { a: '5c', b: '10c' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '10e', cathode: '14e' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+4', to: '5a', color: 'red' },
          { id: 'ref_w2', from: 't+8', to: '9a', color: 'red' },
          { id: 'ref_w3', from: '16a', to: 't-14', color: 'black' },
        ],
      },
    };
  },
};

const t4NpnButtonSwitch: TemplateMetadata = {
  id: 't4_npn_button_switch',
  tier: 4,
  dimensions: ['multipin', 'dividers', 'polarity'],
  drillsMistakes: ['POLARITY_REVERSED', 'SHORT_SAME_ROW', 'NET_MISMATCH'],
  build(seed, rng): TargetCircuit {
    const ledColor = pick(rng, LED_COLORS);
    const btn = getButtonFootprint(5)!;
    const q1 = getNpnFootprint(16, 'd', 0);
    const layout = makeLayoutBase(470, 290);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 56, y: 34 }, { x: 344, y: 34 }] },
      { netId: 'VCC', points: [{ x: 112, y: 34 }, { x: 112, y: 176 }, { x: 118, y: 176 }] },
      { netId: 'VCC', points: [{ x: 344, y: 34 }, { x: 344, y: 50 }] },
      { netId: 'N_TRIG', points: [{ x: 174, y: 176 }, { x: 204, y: 176 }] },
      { netId: 'N_BASE', points: [{ x: 264, y: 176 }, { x: 318, y: 176 }] },
      { netId: 'N_LED', points: [{ x: 344, y: 104 }, { x: 344, y: 114 }] },
      { netId: 'N_COL', points: [{ x: 344, y: 152 }, { x: 344, y: 156 }] },
      { netId: 'GND', points: [{ x: 344, y: 204 }, { x: 344, y: 256 }, { x: 56, y: 256 }] },
    ];
    layout.junctions = [{ netId: 'VCC', x: 112, y: 34 }];
    layout.components = [
      {
        componentId: 'SW1',
        x: 146,
        y: 176,
        orientation: 'horizontal',
        terminals: { a: { x: 118, y: 176 }, b: { x: 174, y: 176 } },
      },
      {
        componentId: 'R1',
        x: 234,
        y: 176,
        orientation: 'horizontal',
        terminals: { a: { x: 204, y: 176 }, b: { x: 264, y: 176 } },
      },
      {
        componentId: 'R2',
        x: 344,
        y: 77,
        orientation: 'vertical',
        terminals: { a: { x: 344, y: 50 }, b: { x: 344, y: 104 } },
      },
      {
        componentId: 'D1',
        x: 344,
        y: 133,
        orientation: 'vertical',
        terminals: { anode: { x: 344, y: 114 }, cathode: { x: 344, y: 152 } },
      },
      {
        componentId: 'Q1',
        x: 344,
        y: 180,
        orientation: 'vertical',
        terminals: {
          collector: { x: 344, y: 156 },
          base: { x: 318, y: 176 },
          emitter: { x: 344, y: 204 },
        },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 24, y: 38, kind: 'vcc' },
      { netId: 'N_TRIG', text: 'N_TRIG', x: 184, y: 162, kind: 'node' },
      { netId: 'N_BASE', text: 'N_BASE', x: 284, y: 162, kind: 'node' },
      { netId: 'N_LED', text: 'N_LED', x: 374, y: 112, kind: 'node' },
      { netId: 'N_COL', text: 'N_COL', x: 374, y: 158, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 24, y: 260, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t4_btn_npn`,
      seed,
      title: 'Pushbutton-Gated NPN Switch',
      subtitle: `Ravine button SW1 triggers Q1 via 10kΩ base resistor to drive 220Ω + D1`,
      templateId: this.id,
      tier: 4,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_TRIG', 'N_BASE', 'N_LED', 'N_COL', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds SW1 and collector resistor R2 (220Ω)',
        N_TRIG: 'N_TRIG: Output of tactile switch SW1 into 10kΩ R1',
        N_BASE: 'N_BASE: Feeds Q1 Base from 10kΩ R1',
        N_LED: 'N_LED: Connects 220Ω R2 to D1 Anode (+)',
        N_COL: 'N_COL: Connects D1 Cathode (−) to Q1 Collector',
        GND: 'GND (−): Connects Q1 Emitter to ground',
      },
      components: [
        { id: 'SW1', type: 'button', nets: { a: 'VCC', b: 'N_TRIG' } },
        { id: 'R1', type: 'resistor', value: '10k', nets: { a: 'N_TRIG', b: 'N_BASE' } },
        { id: 'R2', type: 'resistor', value: '220', nets: { a: 'VCC', b: 'N_LED' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_LED', cathode: 'N_COL' } },
        {
          id: 'Q1',
          type: 'npn',
          nets: { collector: 'N_COL', base: 'N_BASE', emitter: 'GND' },
        },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_sw1', type: 'button', pins: btn },
          { id: 'ref_r1', type: 'resistor', value: '10k', pins: { a: '7b', b: '17b' } },
          { id: 'ref_r2', type: 'resistor', value: '220', pins: { a: '10h', b: '13h' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '13g', cathode: '16g' } },
          { id: 'ref_q1', type: 'npn', orientation: 0, pins: q1 },
        ],
        wires: [
          { id: 'ref_w1', from: 't+4', to: '5a', color: 'red' },
          { id: 'ref_w2', from: 'b+9', to: '10j', color: 'red' },
          { id: 'ref_w3', from: '16f', to: '16e', color: 'amber' },
          { id: 'ref_w4', from: '18a', to: 't-15', color: 'black' },
        ],
      },
    };
  },
};

const t4NpnDividerBias: TemplateMetadata = {
  id: 't4_npn_divider_bias',
  tier: 4,
  dimensions: ['multipin', 'dividers', 'polarity', 'parallel'],
  drillsMistakes: ['POLARITY_REVERSED', 'RAIL_SWAPPED', 'NET_MISMATCH'],
  build(seed, rng): TargetCircuit {
    const rLoad: ResistorValue = pick(rng, ['220', '1k']);
    const ledColor = pick(rng, LED_COLORS);
    const q1 = getNpnFootprint(15, 'd', 0);
    const layout = makeLayoutBase(470, 290);
    layout.wires = [
      { netId: 'VCC', points: [{ x: 56, y: 34 }, { x: 332, y: 34 }] },
      { netId: 'VCC', points: [{ x: 162, y: 34 }, { x: 162, y: 74 }] },
      { netId: 'VCC', points: [{ x: 332, y: 34 }, { x: 332, y: 50 }] },
      { netId: 'N_BASE', points: [{ x: 162, y: 134 }, { x: 162, y: 190 }] },
      { netId: 'N_BASE', points: [{ x: 162, y: 176 }, { x: 306, y: 176 }] },
      { netId: 'N_LED', points: [{ x: 332, y: 104 }, { x: 332, y: 114 }] },
      { netId: 'N_COL', points: [{ x: 332, y: 152 }, { x: 332, y: 156 }] },
      { netId: 'GND', points: [{ x: 162, y: 244 }, { x: 162, y: 260 }, { x: 56, y: 260 }] },
      { netId: 'GND', points: [{ x: 332, y: 204 }, { x: 332, y: 260 }, { x: 162, y: 260 }] },
    ];
    layout.junctions = [
      { netId: 'VCC', x: 162, y: 34 },
      { netId: 'N_BASE', x: 162, y: 176 },
      { netId: 'GND', x: 162, y: 260 },
    ];
    layout.components = [
      {
        componentId: 'R1',
        x: 162,
        y: 104,
        orientation: 'vertical',
        terminals: { a: { x: 162, y: 74 }, b: { x: 162, y: 134 } },
      },
      {
        componentId: 'R2',
        x: 162,
        y: 217,
        orientation: 'vertical',
        terminals: { a: { x: 162, y: 190 }, b: { x: 162, y: 244 } },
      },
      {
        componentId: 'R3',
        x: 332,
        y: 77,
        orientation: 'vertical',
        terminals: { a: { x: 332, y: 50 }, b: { x: 332, y: 104 } },
      },
      {
        componentId: 'D1',
        x: 332,
        y: 133,
        orientation: 'vertical',
        terminals: { anode: { x: 332, y: 114 }, cathode: { x: 332, y: 152 } },
      },
      {
        componentId: 'Q1',
        x: 332,
        y: 180,
        orientation: 'vertical',
        terminals: {
          collector: { x: 332, y: 156 },
          base: { x: 306, y: 176 },
          emitter: { x: 332, y: 204 },
        },
      },
    ];
    layout.labels = [
      { netId: 'VCC', text: '+5V', x: 24, y: 38, kind: 'vcc' },
      { netId: 'N_BASE', text: 'N_BASE', x: 222, y: 164, kind: 'node' },
      { netId: 'N_LED', text: 'N_LED', x: 362, y: 112, kind: 'node' },
      { netId: 'N_COL', text: 'N_COL', x: 362, y: 158, kind: 'node' },
      { netId: 'GND', text: 'GND', x: 24, y: 264, kind: 'gnd' },
    ];

    return {
      id: `circ_${seed}_t4_div_npn`,
      seed,
      title: 'Divider-Biased NPN Stage',
      subtitle: `10kΩ / 1kΩ base voltage divider biasing Q1 driving ${rLoad}Ω + D1`,
      templateId: this.id,
      tier: 4,
      dimensions: [...this.dimensions],
      nets: ['VCC', 'N_BASE', 'N_LED', 'N_COL', 'GND'],
      netDescriptions: {
        VCC: 'VCC (+): Feeds R1 (10kΩ) and R3 (collector resistor)',
        N_BASE: 'N_BASE: Divider midpoint of R1 & R2 connected to Q1 Base',
        N_LED: 'N_LED: Connects R3 to D1 Anode (+)',
        N_COL: 'N_COL: Connects D1 Cathode (−) to Q1 Collector',
        GND: 'GND (−): Returns R2 (1kΩ) and Q1 Emitter to ground',
      },
      components: [
        { id: 'R1', type: 'resistor', value: '10k', nets: { a: 'VCC', b: 'N_BASE' } },
        { id: 'R2', type: 'resistor', value: '1k', nets: { a: 'N_BASE', b: 'GND' } },
        { id: 'R3', type: 'resistor', value: rLoad, nets: { a: 'VCC', b: 'N_LED' } },
        { id: 'D1', type: 'led', color: ledColor, nets: { anode: 'N_LED', cathode: 'N_COL' } },
        {
          id: 'Q1',
          type: 'npn',
          nets: { collector: 'N_COL', base: 'N_BASE', emitter: 'GND' },
        },
      ],
      layout,
      referenceSolution: {
        components: [
          { id: 'ref_q1', type: 'npn', orientation: 0, pins: q1 },
          { id: 'ref_r1', type: 'resistor', value: '10k', pins: { a: '6b', b: '16b' } },
          { id: 'ref_r2', type: 'resistor', value: '1k', pins: { a: '16c', b: '21c' } },
          { id: 'ref_r3', type: 'resistor', value: rLoad, pins: { a: '6g', b: '11g' } },
          { id: 'ref_d1', type: 'led', color: ledColor, pins: { anode: '11h', cathode: '15h' } },
        ],
        wires: [
          { id: 'ref_w1', from: 't+5', to: '6a', color: 'red' },
          { id: 'ref_w2', from: 'b+5', to: '6j', color: 'red' },
          { id: 'ref_w3', from: '15f', to: '15e', color: 'amber' },
          { id: 'ref_w4', from: '17a', to: 't-15', color: 'black' },
          { id: 'ref_w5', from: '21a', to: 't-18', color: 'black' },
        ],
      },
    };
  },
};

export const CIRCUIT_TEMPLATES: readonly TemplateMetadata[] = [
  t1SeriesLedHigh,
  t1SeriesLedLow,
  t1SeriesDualResistor,
  t2LoadedDivider,
  t2ParallelLeds,
  t2ParallelResistorBridge,
  t3SwitchedLed,
  t3PulldownSwitch,
  t3PullupSwitch,
  t4NpnLedDriver,
  t4NpnButtonSwitch,
  t4NpnDividerBias,
];

export interface GenerateCircuitOptions {
  mode?: PracticeMode;
  seed?: number;
  excludeTemplateId?: string;
  forceTier?: 1 | 2 | 3 | 4;
  forceTemplateId?: string;
}

/**
 * Procedurally generates a valid, physically solvable breadboard circuit tailored
 * to the user's SkillProfile, active practice mode, and recent mistake history.
 */
export function generateCircuit(
  profile: SkillProfile,
  options: GenerateCircuitOptions = {},
): TargetCircuit {
  const seed = options.seed ?? ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  const rng = createRng(seed);

  if (options.forceTemplateId) {
    const found = CIRCUIT_TEMPLATES.find((t) => t.id === options.forceTemplateId);
    if (found) return found.build(seed, rng);
  }

  const mode: PracticeMode = options.mode ?? 'adaptive';
  const targetTier: 1 | 2 | 3 | 4 = options.forceTier ?? getEffectiveTier(profile);
  const weakestDim = getWeakestDimension(profile);
  const topMistake = getTopMistake(profile);

  // Filter candidate templates by mode & tier
  let pool: TemplateMetadata[];
  if (mode === 'sandbox') {
    pool = options.forceTier
      ? CIRCUIT_TEMPLATES.filter((t) => t.tier === options.forceTier)
      : [...CIRCUIT_TEMPLATES];
  } else if (mode === 'drill') {
    // Allow templates up to targetTier that exercise the weak spot
    const unlocked = CIRCUIT_TEMPLATES.filter((t) => t.tier <= targetTier);
    const matching = unlocked.filter(
      (t) =>
        t.dimensions.includes(weakestDim) ||
        (topMistake !== null && t.drillsMistakes.includes(topMistake)),
    );
    pool = matching.length > 0 ? matching : unlocked;
  } else {
    // Adaptive mode: focus on current tier, plus review templates from tier - 1 if needed
    const primary = CIRCUIT_TEMPLATES.filter((t) => t.tier === targetTier);
    const review =
      targetTier > 1
        ? CIRCUIT_TEMPLATES.filter(
            (t) =>
              t.tier === targetTier - 1 &&
              (t.dimensions.includes(weakestDim) ||
                (topMistake !== null && t.drillsMistakes.includes(topMistake))),
          )
        : [];
    pool = [...primary, ...review];
  }

  // Avoid immediately repeating the previous template when alternatives exist
  if (options.excludeTemplateId && pool.length > 1) {
    const filtered = pool.filter((t) => t.id !== options.excludeTemplateId);
    if (filtered.length > 0) pool = filtered;
  }

  // Weighted selection favoring targetTier, weakestDim, and topMistake
  const weights = pool.map((tpl) => {
    let w = 10;
    if (tpl.tier === targetTier) w += mode === 'adaptive' ? 14 : 6;
    if (tpl.dimensions.includes(weakestDim)) w += mode === 'drill' ? 28 : 12;
    if (topMistake && tpl.drillsMistakes.includes(topMistake)) {
      w += mode === 'drill' ? 20 : 10;
    }
    return w;
  });

  const totalWeight = weights.reduce((acc, n) => acc + n, 0);
  let cursor = rng() * totalWeight;
  let chosen = pool[0]!;
  for (let i = 0; i < pool.length; i++) {
    cursor -= weights[i]!;
    if (cursor <= 0) {
      chosen = pool[i]!;
      break;
    }
  }

  return chosen.build(seed, rng);
}
