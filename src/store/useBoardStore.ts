import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { generateCircuit } from '../engine/generator';
import {
  getButtonFootprint,
  getNpnFootprint,
  parseHoleId,
} from '../engine/netlist';
import {
  applyAttemptOutcome,
  createInitialSkillProfile,
} from '../engine/progression';
import type {
  AttemptRecord,
  HoleId,
  JumperWire,
  LedColor,
  NetId,
  PlacedComponent,
  PracticeMode,
  ResistorValue,
  SkillProfile,
  TargetCircuit,
  ValidationResult,
  WireColor,
} from '../engine/types';
import { validateCircuit } from '../engine/validator';

export type ActiveTool = 'select' | 'wire' | 'resistor' | 'led' | 'npn' | 'button';

interface BoardSnapshot {
  components: PlacedComponent[];
  wires: JumperWire[];
}

export interface BoardStoreState {
  // Persisted domain state
  profile: SkillProfile;
  history: AttemptRecord[];
  practiceMode: PracticeMode;
  activeCircuit: TargetCircuit;
  components: PlacedComponent[];
  wires: JumperWire[];
  solvedCurrentCircuit: boolean;

  // Ephemeral workbench UI state
  activeTool: ActiveTool;
  wireColor: WireColor;
  resistorValue: ResistorValue;
  ledColor: LedColor;
  stampOrientation: 0 | 1;
  pendingStartHole: HoleId | null;
  hoveredHole: HoleId | null;
  selectedItemId: string | null;
  validation: ValidationResult | null;
  statusToast: string | null;
  showNetHint: boolean;
  hintNetId: NetId | null;
  usedHintOnCurrent: boolean;
  tierUpBanner: boolean;
  undoStack: BoardSnapshot[];
  redoStack: BoardSnapshot[];

  // Actions
  setTool: (tool: ActiveTool) => void;
  setWireColor: (color: WireColor) => void;
  setResistorValue: (val: ResistorValue) => void;
  setLedColor: (color: LedColor) => void;
  toggleStampOrientation: () => void;
  setPracticeMode: (mode: PracticeMode) => void;
  setTierOverride: (tier: (1 | 2 | 3 | 4) | null) => void;
  setHoveredHole: (hole: HoleId | null) => void;
  selectItem: (id: string | null) => void;
  cancelPending: () => void;
  handleHoleClick: (hole: HoleId) => void;
  deleteItem: (id: string) => void;
  undo: () => void;
  redo: () => void;
  resetBoard: () => void;
  checkCircuit: () => ValidationResult;
  generateNextCircuit: (opts?: { forceTier?: 1 | 2 | 3 | 4; forceTemplateId?: string }) => void;
  toggleShowNetHint: () => void;
  setHintNetId: (netId: NetId | null) => void;
  cycleHintNet: () => void;
  resetProgress: () => void;
  exportProgressJson: () => string;
  importProgressJson: (raw: string) => { ok: boolean; error?: string };
  clearToast: () => void;
}

const MAX_HISTORY_UNDO = 40;
const MAX_ATTEMPT_HISTORY = 100;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function getOccupiedHoles(components: readonly PlacedComponent[]): Set<HoleId> {
  const occupied = new Set<HoleId>();
  for (const c of components) {
    for (const h of Object.values(c.pins)) {
      occupied.add(h);
    }
  }
  return occupied;
}

function nextComponentLabel(components: readonly PlacedComponent[], type: PlacedComponent['type']): string {
  const prefix =
    type === 'resistor' ? 'R' : type === 'led' ? 'D' : type === 'npn' ? 'Q' : 'SW';
  const count = components.filter((c) => c.type === type).length + 1;
  return `${prefix}${count}`;
}

const initialProfile = createInitialSkillProfile();
const initialCircuit = generateCircuit(initialProfile, {
  mode: 'adaptive',
  seed: 202601,
});

export const useBoardStore = create<BoardStoreState>()(
  persist(
    (set, get) => ({
      profile: initialProfile,
      history: [],
      practiceMode: 'adaptive',
      activeCircuit: initialCircuit,
      components: [],
      wires: [],
      solvedCurrentCircuit: false,

      activeTool: 'resistor',
      wireColor: 'red',
      resistorValue: '220',
      ledColor: 'red',
      stampOrientation: 0,
      pendingStartHole: null,
      hoveredHole: null,
      selectedItemId: null,
      validation: null,
      statusToast: null,
      showNetHint: false,
      hintNetId: null,
      usedHintOnCurrent: false,
      tierUpBanner: false,
      undoStack: [],
      redoStack: [],

      setTool: (tool) =>
        set({
          activeTool: tool,
          pendingStartHole: null,
          selectedItemId: tool === 'select' ? get().selectedItemId : null,
        }),

      setWireColor: (wireColor) => set({ wireColor }),
      setResistorValue: (resistorValue) => set({ resistorValue }),
      setLedColor: (ledColor) => set({ ledColor }),
      toggleStampOrientation: () =>
        set((s) => ({ stampOrientation: s.stampOrientation === 0 ? 1 : 0 })),

      setPracticeMode: (practiceMode) => set({ practiceMode }),

      setTierOverride: (tierOverride) =>
        set((s) => ({
          profile: { ...s.profile, tierOverride },
        })),

      setHoveredHole: (hoveredHole) => set({ hoveredHole }),

      selectItem: (selectedItemId) => set({ selectedItemId }),

      cancelPending: () => set({ pendingStartHole: null, selectedItemId: null }),

      handleHoleClick: (hole) => {
        const state = get();
        const { activeTool } = state;

        if (activeTool === 'select') {
          const comp = state.components.find((c) => Object.values(c.pins).includes(hole));
          if (comp) {
            set({ selectedItemId: comp.id });
            return;
          }
          const wire = state.wires.find((w) => w.from === hole || w.to === hole);
          set({ selectedItemId: wire ? wire.id : null });
          return;
        }

        // Stamp placement for 4-pin ravine-bridging tactile button
        if (activeTool === 'button') {
          const parsed = parseHoleId(hole);
          if (!parsed || parsed.kind !== 'main') {
            set({ statusToast: 'Place the 4-pin tactile button on the main grid (straddling the center ravine).' });
            return;
          }
          const footprint = getButtonFootprint(parsed.row);
          if (!footprint) return;
          const occupied = getOccupiedHoles(state.components);
          const pinList = Object.values(footprint);
          if (pinList.some((p) => occupied.has(p))) {
            set({ statusToast: 'Cannot place button: one of its 4 ravine pins is already occupied.' });
            return;
          }
          const snapshot: BoardSnapshot = { components: state.components, wires: state.wires };
          const newComp: PlacedComponent = {
            id: makeId('sw'),
            type: 'button',
            label: nextComponentLabel(state.components, 'button'),
            orientation: 0,
            pins: footprint,
          };
          set({
            components: [...state.components, newComp],
            undoStack: [...state.undoStack.slice(-(MAX_HISTORY_UNDO - 1)), snapshot],
            redoStack: [],
            validation: null,
            statusToast: null,
          });
          return;
        }

        // Stamp placement for 3-pin NPN transistor (C-B-E / E-B-C)
        if (activeTool === 'npn') {
          const parsed = parseHoleId(hole);
          if (!parsed || parsed.kind !== 'main') {
            set({ statusToast: 'Place the 3-pin NPN transistor on the main grid rows.' });
            return;
          }
          const footprint = getNpnFootprint(parsed.row, parsed.col, state.stampOrientation);
          const occupied = getOccupiedHoles(state.components);
          if (Object.values(footprint).some((p) => occupied.has(p))) {
            set({ statusToast: 'Cannot place NPN: one of the 3 pin holes is already occupied.' });
            return;
          }
          const snapshot: BoardSnapshot = { components: state.components, wires: state.wires };
          const newComp: PlacedComponent = {
            id: makeId('q'),
            type: 'npn',
            label: nextComponentLabel(state.components, 'npn'),
            orientation: state.stampOrientation,
            pins: footprint,
          };
          set({
            components: [...state.components, newComp],
            undoStack: [...state.undoStack.slice(-(MAX_HISTORY_UNDO - 1)), snapshot],
            redoStack: [],
            validation: null,
            statusToast: null,
          });
          return;
        }

        // Click-to-connect 2-pin placement: wire, resistor, led
        if (!state.pendingStartHole) {
          if (activeTool !== 'wire') {
            const occupied = getOccupiedHoles(state.components);
            if (occupied.has(hole)) {
              set({ statusToast: `Hole ${hole} is already occupied by another component lead.` });
              return;
            }
          }
          set({ pendingStartHole: hole, statusToast: null });
          return;
        }

        if (state.pendingStartHole === hole) {
          set({ pendingStartHole: null });
          return;
        }

        const startHole = state.pendingStartHole;
        const snapshot: BoardSnapshot = { components: state.components, wires: state.wires };

        if (activeTool === 'wire') {
          const duplicate = state.wires.some(
            (w) =>
              (w.from === startHole && w.to === hole) ||
              (w.from === hole && w.to === startHole),
          );
          if (duplicate) {
            set({ pendingStartHole: null, statusToast: 'A wire already connects those exact two holes.' });
            return;
          }
          const newWire: JumperWire = {
            id: makeId('w'),
            from: startHole,
            to: hole,
            color: state.wireColor,
          };
          set({
            wires: [...state.wires, newWire],
            pendingStartHole: null,
            undoStack: [...state.undoStack.slice(-(MAX_HISTORY_UNDO - 1)), snapshot],
            redoStack: [],
            validation: null,
            statusToast: null,
          });
          return;
        }

        const occupied = getOccupiedHoles(state.components);
        if (occupied.has(hole)) {
          set({ statusToast: `Hole ${hole} is already occupied by another component lead.` });
          return;
        }

        if (activeTool === 'resistor') {
          const newComp: PlacedComponent = {
            id: makeId('r'),
            type: 'resistor',
            label: nextComponentLabel(state.components, 'resistor'),
            value: state.resistorValue,
            pins: { a: startHole, b: hole },
          };
          set({
            components: [...state.components, newComp],
            pendingStartHole: null,
            undoStack: [...state.undoStack.slice(-(MAX_HISTORY_UNDO - 1)), snapshot],
            redoStack: [],
            validation: null,
            statusToast: null,
          });
          return;
        }

        if (activeTool === 'led') {
          const newComp: PlacedComponent = {
            id: makeId('d'),
            type: 'led',
            label: nextComponentLabel(state.components, 'led'),
            color: state.ledColor,
            pins: { anode: startHole, cathode: hole },
          };
          set({
            components: [...state.components, newComp],
            pendingStartHole: null,
            undoStack: [...state.undoStack.slice(-(MAX_HISTORY_UNDO - 1)), snapshot],
            redoStack: [],
            validation: null,
            statusToast: null,
          });
        }
      },

      deleteItem: (id) => {
        const state = get();
        const hasComp = state.components.some((c) => c.id === id);
        const hasWire = state.wires.some((w) => w.id === id);
        if (!hasComp && !hasWire) return;
        const snapshot: BoardSnapshot = { components: state.components, wires: state.wires };
        set({
          components: state.components.filter((c) => c.id !== id),
          wires: state.wires.filter((w) => w.id !== id),
          selectedItemId: state.selectedItemId === id ? null : state.selectedItemId,
          undoStack: [...state.undoStack.slice(-(MAX_HISTORY_UNDO - 1)), snapshot],
          redoStack: [],
          validation: null,
        });
      },

      undo: () => {
        const state = get();
        if (state.undoStack.length === 0) return;
        const previous = state.undoStack[state.undoStack.length - 1]!;
        const current: BoardSnapshot = { components: state.components, wires: state.wires };
        set({
          components: previous.components,
          wires: previous.wires,
          undoStack: state.undoStack.slice(0, -1),
          redoStack: [...state.redoStack, current],
          pendingStartHole: null,
          validation: null,
        });
      },

      redo: () => {
        const state = get();
        if (state.redoStack.length === 0) return;
        const next = state.redoStack[state.redoStack.length - 1]!;
        const current: BoardSnapshot = { components: state.components, wires: state.wires };
        set({
          components: next.components,
          wires: next.wires,
          redoStack: state.redoStack.slice(0, -1),
          undoStack: [...state.undoStack, current],
          pendingStartHole: null,
          validation: null,
        });
      },

      resetBoard: () => {
        const state = get();
        if (state.components.length === 0 && state.wires.length === 0) return;
        const snapshot: BoardSnapshot = { components: state.components, wires: state.wires };
        set({
          components: [],
          wires: [],
          undoStack: [...state.undoStack.slice(-(MAX_HISTORY_UNDO - 1)), snapshot],
          redoStack: [],
          pendingStartHole: null,
          selectedItemId: null,
          validation: null,
          statusToast: null,
        });
      },

      checkCircuit: () => {
        const state = get();
        const result = validateCircuit(state.components, state.wires, state.activeCircuit);
        const progression = applyAttemptOutcome(
          state.profile,
          state.activeCircuit,
          result,
          state.usedHintOnCurrent,
          state.solvedCurrentCircuit,
        );
        set({
          validation: result,
          profile: progression.profile,
          history: [progression.attempt, ...state.history].slice(0, MAX_ATTEMPT_HISTORY),
          solvedCurrentCircuit: state.solvedCurrentCircuit || result.valid,
          tierUpBanner: progression.tierUp,
          pendingStartHole: null,
        });
        return result;
      },

      generateNextCircuit: (opts) => {
        const state = get();
        const next = generateCircuit(state.profile, {
          mode: state.practiceMode,
          excludeTemplateId: state.activeCircuit.templateId,
          forceTier: opts?.forceTier,
          forceTemplateId: opts?.forceTemplateId,
        });
        set({
          activeCircuit: next,
          components: [],
          wires: [],
          solvedCurrentCircuit: false,
          pendingStartHole: null,
          selectedItemId: null,
          validation: null,
          statusToast: null,
          showNetHint: false,
          hintNetId: null,
          usedHintOnCurrent: false,
          tierUpBanner: false,
          undoStack: [],
          redoStack: [],
        });
      },

      toggleShowNetHint: () => {
        const state = get();
        if (state.showNetHint) {
          set({ showNetHint: false, hintNetId: null });
          return;
        }
        const internalNets = state.activeCircuit.nets.filter((n) => n !== 'VCC' && n !== 'GND');
        const firstNet = internalNets[0] ?? state.activeCircuit.nets[0] ?? 'VCC';
        set({
          showNetHint: true,
          hintNetId: firstNet,
          usedHintOnCurrent: true,
        });
      },

      setHintNetId: (netId) =>
        set((s) => ({
          showNetHint: netId !== null,
          hintNetId: netId,
          usedHintOnCurrent: s.usedHintOnCurrent || netId !== null,
        })),

      cycleHintNet: () => {
        const state = get();
        const nets = state.activeCircuit.nets;
        if (nets.length === 0) return;
        const currIdx = state.hintNetId ? nets.indexOf(state.hintNetId) : -1;
        const nextNet = nets[(currIdx + 1) % nets.length]!;
        set({
          showNetHint: true,
          hintNetId: nextNet,
          usedHintOnCurrent: true,
        });
      },

      resetProgress: () => {
        const fresh = createInitialSkillProfile();
        const nextCircuit = generateCircuit(fresh, { mode: 'adaptive' });
        set({
          profile: fresh,
          history: [],
          practiceMode: 'adaptive',
          activeCircuit: nextCircuit,
          components: [],
          wires: [],
          solvedCurrentCircuit: false,
          pendingStartHole: null,
          selectedItemId: null,
          validation: null,
          showNetHint: false,
          hintNetId: null,
          usedHintOnCurrent: false,
          tierUpBanner: false,
          undoStack: [],
          redoStack: [],
          statusToast: 'Progress reset to Tier 1.',
        });
      },

      exportProgressJson: () => {
        const { profile, history, practiceMode } = get();
        return JSON.stringify(
          {
            schema: 'nodavrel_state_v1',
            exportedAt: new Date().toISOString(),
            practiceMode,
            profile,
            history,
          },
          null,
          2,
        );
      },

      importProgressJson: (raw) => {
        try {
          const parsed = JSON.parse(raw) as {
            schema?: string;
            profile?: SkillProfile;
            history?: AttemptRecord[];
            practiceMode?: PracticeMode;
          };
          if (
            !parsed ||
            typeof parsed !== 'object' ||
            !parsed.profile ||
            !parsed.profile.mastery ||
            !parsed.profile.mistakes
          ) {
            return { ok: false, error: 'Invalid Nodavrel backup JSON structure.' };
          }
          const mergedProfile: SkillProfile = {
            ...createInitialSkillProfile(),
            ...parsed.profile,
            mastery: {
              ...createInitialSkillProfile().mastery,
              ...parsed.profile.mastery,
            },
            mistakes: {
              ...createInitialSkillProfile().mistakes,
              ...parsed.profile.mistakes,
            },
          };
          set({
            profile: mergedProfile,
            history: Array.isArray(parsed.history)
              ? parsed.history.slice(0, MAX_ATTEMPT_HISTORY)
              : [],
            practiceMode: parsed.practiceMode ?? 'adaptive',
            statusToast: 'Progress imported successfully.',
          });
          return { ok: true };
        } catch {
          return { ok: false, error: 'Could not parse JSON file.' };
        }
      },

      clearToast: () => set({ statusToast: null }),
    }),
    {
      name: 'nodavrel_state_v1',
      version: 1,
      partialize: (state) => ({
        profile: state.profile,
        history: state.history,
        practiceMode: state.practiceMode,
        activeCircuit: state.activeCircuit,
        components: state.components,
        wires: state.wires,
        solvedCurrentCircuit: state.solvedCurrentCircuit,
      }),
    },
  ),
);
