export type MainColumn = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j';
export type RailSide = 't' | 'b';
export type RailPolarity = '+' | '-';

/**
 * Hole identifier on the 30-row breadboard:
 * - Main grid: `${row}${col}` where row is 1..30 and col is a..j (e.g., "12a", "12f")
 * - Power rails: `${side}${polarity}${index}` where side is 't'|'b', polarity is '+'|'-', index is 1..25
 */
export type HoleId = string;

export type NetId = string;

export type ComponentType = 'resistor' | 'led' | 'npn' | 'button';

export type ResistorValue = '220' | '1k' | '10k';

export type LedColor = 'red' | 'green' | 'amber' | 'cyan';

export type WireColor = 'red' | 'black' | 'amber' | 'emerald' | 'sky' | 'violet';

export interface PlacedComponent {
  id: string;
  type: ComponentType;
  label?: string;
  value?: ResistorValue;
  color?: LedColor;
  orientation?: 0 | 1;
  /**
   * Named pins mapped to physical breadboard holes:
   * - resistor: { a, b }
   * - led:      { anode, cathode }
   * - npn:      { collector, base, emitter }
   * - button:   { a1, a2, b1, b2 } (4-pin ravine-bridging tactile switch; a1<->a2 and b1<->b2 internally shorted)
   */
  pins: Record<string, HoleId>;
}

export interface JumperWire {
  id: string;
  from: HoleId;
  to: HoleId;
  color: WireColor;
}

export interface TargetComponentSpec {
  id: string;
  type: ComponentType;
  value?: ResistorValue;
  color?: LedColor;
  /**
   * Named terminals mapped to canonical schematic NetIds:
   * - resistor: { a, b }
   * - led:      { anode, cathode }
   * - npn:      { collector, base, emitter }
   * - button:   { a, b }
   */
  nets: Record<string, NetId>;
}

export type SkillDimension =
  | 'series'
  | 'parallel'
  | 'polarity'
  | 'dividers'
  | 'multipin';

export type MistakeCode =
  | 'SHORT_SAME_ROW'
  | 'POLARITY_REVERSED'
  | 'RAIL_SWAPPED'
  | 'MISSING_COMPONENT'
  | 'NET_MISMATCH';

export type PracticeMode = 'adaptive' | 'drill' | 'sandbox';

export interface SchematicPoint {
  x: number;
  y: number;
}

export interface SchematicWireSegment {
  netId: NetId;
  points: SchematicPoint[];
}

export interface SchematicComponentPlacement {
  componentId: string;
  x: number;
  y: number;
  orientation: 'horizontal' | 'vertical';
  /** Terminal coordinates in schematic SVG space for net dots & label alignment */
  terminals: Record<string, SchematicPoint>;
}

export interface SchematicNetLabel {
  netId: NetId;
  text: string;
  x: number;
  y: number;
  kind: 'vcc' | 'gnd' | 'node';
}

export interface SchematicLayout {
  width: number;
  height: number;
  wires: SchematicWireSegment[];
  components: SchematicComponentPlacement[];
  labels: SchematicNetLabel[];
  junctions: Array<{ netId: NetId; x: number; y: number }>;
}

export interface TargetCircuit {
  id: string;
  seed: number;
  title: string;
  subtitle: string;
  templateId: string;
  tier: 1 | 2 | 3 | 4;
  dimensions: SkillDimension[];
  nets: NetId[];
  netDescriptions: Record<NetId, string>;
  components: TargetComponentSpec[];
  layout: SchematicLayout;
  /** Provably valid physical breadboard realization used to verify generator solvability */
  referenceSolution: {
    components: PlacedComponent[];
    wires: JumperWire[];
  };
}

export interface ValidationDiagnostic {
  code: MistakeCode;
  message: string;
  componentIds?: string[];
  holes?: HoleId[];
  targetNet?: NetId;
}

export interface ValidationResult {
  valid: boolean;
  diagnostics: ValidationDiagnostic[];
  matchedNets: Record<NetId, string>;
  shortedHoles: HoleId[];
  validHoles: HoleId[];
  matchedComponentMap: Record<string, string>;
}

export interface SkillProfile {
  tier: 1 | 2 | 3 | 4;
  tierOverride: (1 | 2 | 3 | 4) | null;
  xp: number;
  streak: number;
  bestStreak: number;
  totalAttempts: number;
  totalSolved: number;
  mastery: Record<SkillDimension, number>;
  mistakes: Record<MistakeCode, number>;
}

export interface AttemptRecord {
  id: string;
  timestamp: number;
  circuitId: string;
  templateId: string;
  tier: 1 | 2 | 3 | 4;
  dimensions: SkillDimension[];
  passed: boolean;
  errorCodes: MistakeCode[];
  usedHint: boolean;
}
