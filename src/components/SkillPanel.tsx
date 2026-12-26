import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Flame,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import {
  ALL_DIMENSIONS,
  ALL_MISTAKE_CODES,
  getEffectiveTier,
  getWeakestDimension,
} from '../engine/progression';
import type { MistakeCode, PracticeMode, SkillDimension } from '../engine/types';
import { useBoardStore } from '../store/useBoardStore';

const DIMENSION_LABELS: Record<SkillDimension, string> = {
  series: 'Series Chains',
  parallel: 'Parallel Branches',
  polarity: 'Polarity (LEDs)',
  dividers: 'Dividers & Nodes',
  multipin: 'Multi-Pin / Ravine',
};

const MISTAKE_LABELS: Record<MistakeCode, string> = {
  SHORT_SAME_ROW: 'Same-Row Short',
  POLARITY_REVERSED: 'Reversed Polarity',
  RAIL_SWAPPED: 'Rail Swap (VCC/GND)',
  MISSING_COMPONENT: 'Missing / Wrong Part',
  NET_MISMATCH: 'Net Mismatch',
};

const MODES: Array<{ id: PracticeMode; label: string }> = [
  { id: 'adaptive', label: 'Adaptive' },
  { id: 'drill', label: 'Drill Weak Spot' },
  { id: 'sandbox', label: 'Sandbox' },
];

export function SkillPanel() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const profile = useBoardStore((s) => s.profile);
  const practiceMode = useBoardStore((s) => s.practiceMode);
  const setPracticeMode = useBoardStore((s) => s.setPracticeMode);
  const setTierOverride = useBoardStore((s) => s.setTierOverride);
  const generateNextCircuit = useBoardStore((s) => s.generateNextCircuit);
  const resetProgress = useBoardStore((s) => s.resetProgress);
  const exportProgressJson = useBoardStore((s) => s.exportProgressJson);
  const importProgressJson = useBoardStore((s) => s.importProgressJson);

  const effectiveTier = getEffectiveTier(profile);
  const weakestDim = getWeakestDimension(profile);
  const totalMistakes = ALL_MISTAKE_CODES.reduce((acc, code) => acc + profile.mistakes[code], 0);

  const handleExport = () => {
    const json = exportProgressJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nodavrel-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProgressJson(String(reader.result ?? ''));
      setImportError(res.ok ? null : (res.error ?? 'Import failed'));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside
      data-panel="skill"
      className="flex flex-col gap-3 rounded-lg border border-slate-800/90 bg-[#0c1017]/95 p-3.5"
    >
      {/* Top Level & Streak Stats */}
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-wider text-slate-400">
              Skill Tier
            </span>
            <span
              data-skill-tier
              className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-300"
            >
              T{effectiveTier}
            </span>
            {profile.tierOverride !== null && (
              <span className="font-mono text-[10px] text-amber-400">(manual)</span>
            )}
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-500">
            {profile.xp} XP · {profile.totalSolved} solved
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#090b0f] px-2.5 py-1.5">
          <Flame
            className={`h-4 w-4 ${profile.streak > 0 ? 'text-amber-400' : 'text-slate-600'}`}
          />
          <div className="text-right leading-tight">
            <div data-streak className="font-mono text-sm font-bold text-slate-100">
              {profile.streak}
            </div>
            <div className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
              Streak
            </div>
          </div>
        </div>
      </div>

      {/* Mode Selector */}
      <div>
        <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-500">
          Practice Mode
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-800 bg-[#090b0f] p-0.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-mode={m.id}
              onClick={() => setPracticeMode(m.id)}
              className={`rounded px-1.5 py-1 font-mono text-[10.5px] transition-colors cursor-pointer ${
                practiceMode === m.id
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tier Override Selector */}
      <div>
        <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-500">
          <span>Target Difficulty</span>
          <span className="text-slate-400">Auto: T{profile.tier}</span>
        </div>
        <div className="grid grid-cols-5 gap-1 rounded-md border border-slate-800 bg-[#090b0f] p-0.5">
          {([null, 1, 2, 3, 4] as const).map((t) => {
            const active = profile.tierOverride === t;
            return (
              <button
                key={t === null ? 'auto' : `t${t}`}
                type="button"
                onClick={() => setTierOverride(t)}
                className={`rounded py-1 font-mono text-[10.5px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                {t === null ? 'Auto' : `T${t}`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Generate Next Circuit CTA */}
      <button
        type="button"
        data-action="generate-circuit"
        onClick={() => generateNextCircuit()}
        className="flex w-full items-center justify-center gap-2 rounded-md border border-sky-500/50 bg-sky-500/15 px-3 py-2 font-mono text-xs font-semibold text-sky-200 hover:bg-sky-500/25 active:translate-y-[0.5px] transition-colors cursor-pointer"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span>Generate Next Circuit</span>
      </button>

      {/* Mastery Breakdown */}
      <div className="border-t border-slate-800/80 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            <Sparkles className="h-3 w-3 text-emerald-400" />
            Mastery Profile
          </span>
          <span className="flex items-center gap-1 font-mono text-[10px] text-amber-400">
            <Target className="h-3 w-3" />
            Focus: {DIMENSION_LABELS[weakestDim]}
          </span>
        </div>

        <div className="space-y-2">
          {ALL_DIMENSIONS.map((dim) => {
            const val = profile.mastery[dim];
            const isWeakest = dim === weakestDim;
            return (
              <div key={dim} data-mastery-dim={dim}>
                <div className="mb-0.5 flex items-center justify-between font-mono text-[11px]">
                  <span className={isWeakest ? 'text-amber-300' : 'text-slate-300'}>
                    {DIMENSION_LABELS[dim]}
                  </span>
                  <span className="text-slate-400">{val}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isWeakest
                        ? 'bg-amber-400'
                        : val >= 70
                          ? 'bg-emerald-400'
                          : 'bg-sky-400'
                    }`}
                    style={{ width: `${Math.max(4, val)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mistake Log / Weak-Spot Diagnostics */}
      <div className="border-t border-slate-800/80 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            <AlertTriangle className="h-3 w-3 text-rose-400" />
            Mistake Telemetry
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            {totalMistakes} logged
          </span>
        </div>

        <div className="space-y-1">
          {ALL_MISTAKE_CODES.map((code) => {
            const count = profile.mistakes[code];
            return (
              <div
                key={code}
                data-mistake-code={code}
                className="flex items-center justify-between rounded bg-[#090b0f] px-2 py-1 font-mono text-[11px]"
              >
                <span className={count > 0 ? 'text-slate-200' : 'text-slate-500'}>
                  {MISTAKE_LABELS[code]}
                </span>
                <span
                  data-mistake-count={code}
                  className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
                    count > 0
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-slate-800/80 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Persistence Footer: Export / Import / Reset */}
      <div className="mt-auto border-t border-slate-800/80 pt-3">
        {importError && (
          <div className="mb-2 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 font-mono text-[10px] text-rose-300">
            {importError}
          </div>
        )}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1 rounded border border-slate-800 bg-[#090b0f] px-2 py-1 font-mono text-[10px] text-slate-400 hover:border-slate-700 hover:text-slate-200 cursor-pointer"
              title="Export progress as versioned JSON"
            >
              <Download className="h-3 w-3" />
              Export
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 rounded border border-slate-800 bg-[#090b0f] px-2 py-1 font-mono text-[10px] text-slate-400 hover:border-slate-700 hover:text-slate-200 cursor-pointer"
              title="Import saved JSON progress"
            >
              <Upload className="h-3 w-3" />
              Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex items-center gap-1 rounded border border-slate-800 bg-[#090b0f] px-2 py-1 font-mono text-[10px] text-slate-500 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  resetProgress();
                  setConfirmReset(false);
                }}
                className="rounded border border-rose-500/50 bg-rose-500/20 px-2 py-1 font-mono text-[10px] font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded border border-slate-800 px-1.5 py-1 font-mono text-[10px] text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
