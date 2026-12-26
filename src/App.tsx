import { useEffect } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { BreadboardSVG } from './components/BreadboardSVG';
import { SchematicView } from './components/SchematicView';
import { SkillPanel } from './components/SkillPanel';
import { Toolbar } from './components/Toolbar';
import { useBoardStore } from './store/useBoardStore';

export function App() {
  const validation = useBoardStore((s) => s.validation);
  const statusToast = useBoardStore((s) => s.statusToast);
  const tierUpBanner = useBoardStore((s) => s.tierUpBanner);
  const clearToast = useBoardStore((s) => s.clearToast);
  const generateNextCircuit = useBoardStore((s) => s.generateNextCircuit);

  // Global workbench keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const state = useBoardStore.getState();

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) state.redo();
        else state.undo();
        return;
      }

      if (e.key === 'Escape') {
        state.cancelPending();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedItemId) {
        e.preventDefault();
        state.deleteItem(state.selectedItemId);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        state.checkCircuit();
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'v':
          state.setTool('select');
          break;
        case 'w':
          state.setTool('wire');
          break;
        case '1':
          state.setTool('resistor');
          break;
        case '2':
          state.setTool('led');
          break;
        case '3':
          state.setTool('button');
          break;
        case '4':
          state.setTool('npn');
          break;
        case 'r':
          state.toggleStampOrientation();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="workbench-grid flex min-h-screen flex-col">
      <Toolbar />

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-3.5 p-3.5 lg:grid-cols-[1fr_300px]">
        {/* Left Workbench Column: Schematic + Diagnostics + Breadboard */}
        <div className="flex min-w-0 flex-col gap-3">
          <SchematicView />

          {/* Diagnostics / Validation Feedback Bar */}
          {validation && (
            <div
              data-validation-status={validation.valid ? 'valid' : 'invalid'}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 font-mono text-xs ${
                validation.valid
                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-200'
                  : 'border-rose-500/50 bg-rose-500/10 text-rose-200'
              }`}
            >
              {validation.valid ? (
                <>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <span className="font-semibold text-emerald-300">
                        NETLIST MATCHED
                      </span>{' '}
                      — All nodes, discrete values, and polarities verified.
                      {tierUpBanner && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                          <Sparkles className="h-3 w-3" /> Tier Up!
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => generateNextCircuit()}
                    className="flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/25 px-2.5 py-1 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/35 cursor-pointer"
                  >
                    <span>Next Circuit</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <div className="flex w-full flex-col gap-1.5">
                  {validation.diagnostics.map((d, idx) => (
                    <div key={`${d.code}_${idx}`} className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <div>
                        <span
                          data-error-code={d.code}
                          className="mr-2 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-rose-200"
                        >
                          {d.code}
                        </span>
                        <span className="text-slate-200">{d.message}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {statusToast && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 font-mono text-xs text-amber-200">
              <div className="flex items-center gap-2">
                <Info className="h-3.5 w-3.5 text-amber-400" />
                <span>{statusToast}</span>
              </div>
              <button
                type="button"
                onClick={clearToast}
                className="text-[11px] text-amber-400 hover:text-amber-200 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <BreadboardSVG />
        </div>

        {/* Right Column: Adaptive Skill Dashboard */}
        <SkillPanel />
      </main>
    </div>
  );
}

export default App;
