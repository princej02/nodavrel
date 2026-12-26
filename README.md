# nodavrel

**Live App:** [nodavrel.princej02-dev.workers.dev](https://nodavrel.princej02-dev.workers.dev/)

**Adaptive breadboard circuit workbench** — a client-side dark-terminal training tool that procedurally generates 2D schematics tailored to your mastery profile, lets you build them on an interactive 30-row SVG breadboard, and validates your wiring via a **Union-Find (DSU) netlist graph matcher** (no SPICE required).

## Features

- **Union-Find Netlist Engine (`src/engine/netlist.ts`)**: Models a 30-row breadboard (`a–e` and `f–j` isolated across the center DIP ravine), pre-linked dual power rails (`+5V VCC` / `GND`), curved jumper wires, and 4-pin ravine-bridging tactile switch bridges.
- **Canonical Graph Matching & Actionable Diagnostics (`src/engine/validator.ts`)**: Backtracking bijection matches your physical layout against the schematic regardless of alternative wire routings, while enforcing discrete resistor values (`220Ω`, `1kΩ`, `10kΩ`) and LED/NPN polarity. Emits structured error codes:
  - `SHORT_SAME_ROW`
  - `POLARITY_REVERSED`
  - `RAIL_SWAPPED`
  - `MISSING_COMPONENT`
  - `NET_MISMATCH`
- **Procedural Circuit Generator (`src/engine/generator.ts`)**: 12 composable templates across Tiers 1–4 (high/low-side series LEDs, dual-resistor chains, loaded voltage dividers, parallel branches, series-parallel bridges, ravine-bridging pull-up/pull-down switches, and NPN transistor drivers), each backed by a verified physical breadboard realization.
- **Adaptive Mastery & Mistake Telemetry (`src/engine/progression.ts`)**: Tracks mastery across **Series**, **Parallel**, **Polarity**, **Dividers**, and **Multi-Pin / Ravine** dimensions, logs mistake frequencies, supports *Adaptive*, *Drill Weak Spot*, and *Sandbox* modes plus manual Tier 1–4 overrides, and persists versioned state (`nodavrel_state_v1`) in `localStorage` with JSON Export/Import and Reset.
- **Pure Inline SVG Workbench**:
  - Live hover strip highlighting (`12a–12e` vs `12f–12j` + connected jumper wires)
  - Click-to-connect placement with live cursor previews for Wires, Resistors (with EIA color bands), and LEDs
  - Single-click footprint stamps with `R` flip for 3-pin NPN transistors (`C·B·E` / `E·B·C`) and 4-pin ravine-bridging tactile switches
  - Interactive **Show Net** inspector highlighting one schematic node at a time in amber

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `V` | Select / Delete tool |
| `W` | Jumper Wire tool |
| `1` | Resistor tool (`220Ω` / `1kΩ` / `10kΩ`) |
| `2` | LED tool (Click 1: Anode `+`, Click 2: Cathode `−`) |
| `3` | 4-Pin Tactile Button stamp (bridges center ravine) |
| `4` | 3-Pin NPN Transistor stamp |
| `R` | Flip NPN pin orientation (`C·B·E` ↔ `E·B·C`) |
| `Enter` | Check Circuit |
| `Esc` | Cancel pending placement |
| `⌘Z` / `⇧⌘Z` | Undo / Redo |
| `Delete` / `Backspace` / Right-click | Delete selected or clicked component/wire |

## Development

```bash
pnpm install
pnpm dev
```

### Verification Commands

```bash
pnpm run typecheck   # tsc --noEmit
pnpm test            # vitest run
pnpm run build       # tsc -b && vite build
```

## Architecture

```text
src/
├── engine/
│   ├── types.ts        # Core domain, schematic layout, validation & skill types
│   ├── netlist.ts      # 30-row breadboard topology + Union-Find (DSU)
│   ├── validator.ts    # Backtracking netlist bijection & structured error diagnostics
│   ├── generator.ts    # Tier 1–4 procedural schematic & reference solution generator
│   ├── progression.ts  # Adaptive tiering, mastery updates & weak-spot targeting
│   └── engine.test.ts  # Vitest unit suite
├── store/
│   └── useBoardStore.ts # Zustand store with versioned localStorage persistence & undo/redo
└── components/
    ├── BreadboardSVG.tsx # Interactive 30-row SVG breadboard with live previews & overlays
    ├── SchematicView.tsx # Dynamic 2D inline SVG schematic renderer & net inspector
    ├── SkillPanel.tsx    # Tier, streak, mastery bars, mistake log & JSON export/import
    └── Toolbar.tsx       # Component tools, value/color pickers, undo/redo & check controls
```
