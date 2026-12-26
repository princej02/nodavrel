import {
  Cable,
  CheckCircle2,
  Cpu,
  Eye,
  Lightbulb,
  MousePointer2,
  Redo2,
  RotateCcw,
  RotateCw,
  SquareDot,
  Trash2,
  Undo2,
  Zap,
} from 'lucide-react';
import type { LedColor, ResistorValue, WireColor } from '../engine/types';
import { useBoardStore, type ActiveTool } from '../store/useBoardStore';

const WIRE_COLORS: Array<{ id: WireColor; hex: string; label: string }> = [
  { id: 'red', hex: '#ef4444', label: 'Red (VCC)' },
  { id: 'black', hex: '#475569', label: 'Black (GND)' },
  { id: 'amber', hex: '#f59e0b', label: 'Amber' },
  { id: 'emerald', hex: '#10b981', label: 'Emerald' },
  { id: 'sky', hex: '#38bdf8', label: 'Sky' },
  { id: 'violet', hex: '#a855f7', label: 'Violet' },
];

const RESISTOR_VALUES: Array<{ id: ResistorValue; label: string; bands: string[] }> = [
  { id: '220', label: '220Ω', bands: ['#ef4444', '#ef4444', '#92400e'] },
  { id: '1k', label: '1kΩ', bands: ['#92400e', '#1e293b', '#ef4444'] },
  { id: '10k', label: '10kΩ', bands: ['#92400e', '#1e293b', '#f97316'] },
];

const LED_COLORS: Array<{ id: LedColor; hex: string; label: string }> = [
  { id: 'red', hex: '#f43f5e', label: 'Red' },
  { id: 'green', hex: '#10b981', label: 'Green' },
  { id: 'amber', hex: '#f59e0b', label: 'Amber' },
  { id: 'cyan', hex: '#06b6d4', label: 'Cyan' },
];

interface ToolItem {
  id: ActiveTool;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

const TOOLS: ToolItem[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: <MousePointer2 className="h-3.5 w-3.5" /> },
  { id: 'wire', label: 'Wire', shortcut: 'W', icon: <Cable className="h-3.5 w-3.5" /> },
  { id: 'resistor', label: 'Resistor', shortcut: '1', icon: <Zap className="h-3.5 w-3.5" /> },
  { id: 'led', label: 'LED', shortcut: '2', icon: <Lightbulb className="h-3.5 w-3.5" /> },
  { id: 'button', label: 'Button', shortcut: '3', icon: <SquareDot className="h-3.5 w-3.5" /> },
  { id: 'npn', label: 'NPN', shortcut: '4', icon: <Cpu className="h-3.5 w-3.5" /> },
];

export function Toolbar() {
  const activeTool = useBoardStore((s) => s.activeTool);
  const wireColor = useBoardStore((s) => s.wireColor);
  const resistorValue = useBoardStore((s) => s.resistorValue);
  const ledColor = useBoardStore((s) => s.ledColor);
  const stampOrientation = useBoardStore((s) => s.stampOrientation);
  const selectedItemId = useBoardStore((s) => s.selectedItemId);
  const undoStack = useBoardStore((s) => s.undoStack);
  const redoStack = useBoardStore((s) => s.redoStack);
  const showNetHint = useBoardStore((s) => s.showNetHint);
  const hintNetId = useBoardStore((s) => s.hintNetId);

  const setTool = useBoardStore((s) => s.setTool);
  const setWireColor = useBoardStore((s) => s.setWireColor);
  const setResistorValue = useBoardStore((s) => s.setResistorValue);
  const setLedColor = useBoardStore((s) => s.setLedColor);
  const toggleStampOrientation = useBoardStore((s) => s.toggleStampOrientation);
  const deleteItem = useBoardStore((s) => s.deleteItem);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const resetBoard = useBoardStore((s) => s.resetBoard);
  const toggleShowNetHint = useBoardStore((s) => s.toggleShowNetHint);
  const checkCircuit = useBoardStore((s) => s.checkCircuit);

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0d1117]/95 px-4 py-2.5 backdrop-blur">
      {/* Brand + Tool Strip */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 pr-2 border-r border-slate-800">
          <div className="flex h-6 w-6 items-center justify-center rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-mono text-xs font-bold">
            N
          </div>
          <span className="font-mono text-sm font-semibold tracking-tight text-slate-100">
            nodavrel
          </span>
          <span className="hidden sm:inline-block rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            DSU v1
          </span>
        </div>

        {/* Component / Tool Selector */}
        <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#090b0f] p-0.5">
          {TOOLS.map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                data-tool={tool.id}
                onClick={() => setTool(tool.id)}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
                title={`${tool.label} (${tool.shortcut})`}
              >
                {tool.icon}
                <span>{tool.label}</span>
                <kbd className="hidden md:inline-block rounded bg-slate-900/90 px-1 text-[10px] text-slate-500">
                  {tool.shortcut}
                </kbd>
              </button>
            );
          })}
        </div>

        {/* Contextual Tool Options */}
        {activeTool === 'wire' && (
          <div className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#090b0f] px-2 py-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
              Color
            </span>
            {WIRE_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setWireColor(c.id)}
                title={c.label}
                aria-label={c.label}
                className={`h-4 w-4 rounded-full transition-transform cursor-pointer ${
                  wireColor === c.id ? 'scale-115 ring-2 ring-white ring-offset-1 ring-offset-[#090b0f]' : 'opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        )}

        {activeTool === 'resistor' && (
          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#090b0f] p-0.5">
            {RESISTOR_VALUES.map((rv) => (
              <button
                key={rv.id}
                type="button"
                data-resistor-value={rv.id}
                onClick={() => setResistorValue(rv.id)}
                className={`flex items-center gap-1.5 rounded px-2 py-1 font-mono text-xs transition-colors cursor-pointer ${
                  resistorValue === rv.id
                    ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-0.5">
                  {rv.bands.map((b, i) => (
                    <span
                      key={i}
                      className="h-2.5 w-1 rounded-[1px]"
                      style={{ backgroundColor: b }}
                    />
                  ))}
                </span>
                <span>{rv.label}</span>
              </button>
            ))}
          </div>
        )}

        {activeTool === 'led' && (
          <div className="flex items-center gap-2 rounded-md border border-slate-800 bg-[#090b0f] px-2 py-1">
            <div className="flex items-center gap-1.5">
              {LED_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setLedColor(c.id)}
                  title={`${c.label} LED`}
                  aria-label={`${c.label} LED`}
                  className={`h-4 w-4 rounded-full transition-transform cursor-pointer ${
                    ledColor === c.id ? 'scale-115 ring-2 ring-white ring-offset-1 ring-offset-[#090b0f]' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
            <span className="border-l border-slate-800 pl-2 font-mono text-[10px] text-slate-400">
              <span className="text-emerald-400">+Anode</span> →{' '}
              <span className="text-rose-400">−Cathode</span>
            </span>
          </div>
        )}

        {activeTool === 'npn' && (
          <button
            type="button"
            onClick={toggleStampOrientation}
            className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#090b0f] px-2.5 py-1.5 font-mono text-xs text-slate-300 hover:border-slate-700 hover:text-white cursor-pointer"
            title="Flip pin order (R)"
          >
            <RotateCw className="h-3.5 w-3.5 text-sky-400" />
            <span>Pins: {stampOrientation === 0 ? 'C · B · E' : 'E · B · C'}</span>
            <kbd className="rounded bg-slate-900 px-1 text-[10px] text-slate-500">R</kbd>
          </button>
        )}

        {activeTool === 'button' && (
          <span className="rounded-md border border-slate-800 bg-[#090b0f] px-2.5 py-1.5 font-mono text-[11px] text-slate-400">
            Click main row to stamp 4-pin tactile switch across center ravine (e–f)
          </span>
        )}

        {activeTool === 'select' && selectedItemId && (
          <button
            type="button"
            onClick={() => deleteItem(selectedItemId)}
            className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 font-mono text-xs text-rose-300 hover:bg-rose-500/20 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Selected</span>
          </button>
        )}
      </div>

      {/* Right Action Cluster */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-0.5 rounded-md border border-slate-800 bg-[#090b0f] p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={undoStack.length === 0}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Undo (⌘Z)"
            aria-label="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoStack.length === 0}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Redo (⇧⌘Z)"
            aria-label="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetBoard}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300 cursor-pointer"
            title="Clear Board"
            aria-label="Reset Board"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          data-action="toggle-hint"
          onClick={toggleShowNetHint}
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
            showNetHint
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              : 'border-slate-800 bg-[#090b0f] text-slate-300 hover:border-slate-700 hover:text-amber-300'
          }`}
          title="Inspect one schematic net at a time"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{showNetHint && hintNetId ? `Net: ${hintNetId}` : 'Show Net'}</span>
        </button>

        <button
          type="button"
          data-action="check-circuit"
          onClick={checkCircuit}
          className="flex items-center gap-1.5 rounded-md border border-emerald-500/60 bg-emerald-500/20 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 active:translate-y-[0.5px] transition-colors cursor-pointer"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Check Circuit</span>
        </button>
      </div>
    </header>
  );
}
