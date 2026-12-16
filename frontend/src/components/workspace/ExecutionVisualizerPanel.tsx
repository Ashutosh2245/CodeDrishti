import React, { useEffect } from 'react';
import {
  GitBranch,
  Layers,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Terminal,
  Variable,
} from 'lucide-react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export const ExecutionVisualizerPanel: React.FC = () => {
  const {
    executionResult,
    executionTrace,
    currentTraceStep,
    isPlayingTrace,
    playbackSpeedMs,
    setCurrentTraceStep,
    setIsPlayingTrace,
    setPlaybackSpeedMs,
  } = useWorkspaceStore();

  const totalSteps = executionTrace?.steps.length ?? 0;
  const activeStep = executionTrace?.steps[currentTraceStep];

  useEffect(() => {
    if (!isPlayingTrace || totalSteps === 0) return;
    if (currentTraceStep >= totalSteps - 1) {
      setIsPlayingTrace(false);
      return;
    }
    const timer = setTimeout(() => {
      setCurrentTraceStep(Math.min(totalSteps - 1, currentTraceStep + 1));
    }, playbackSpeedMs);
    return () => clearTimeout(timer);
  }, [isPlayingTrace, currentTraceStep, totalSteps, playbackSpeedMs, setCurrentTraceStep, setIsPlayingTrace]);

  const effectiveResult = executionTrace?.executionResult ?? executionResult;

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-zinc-950/90 p-3 space-y-3">
      {/* Header & Trace Playback Controls */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-white">Execution Visualizer</span>
            {executionTrace && (
              <Badge tone="indigo">
                {executionTrace.tracerBackend} • Step {totalSteps > 0 ? currentTraceStep + 1 : 0}/{totalSteps}
              </Badge>
            )}
            {activeStep && <Badge tone="purple">Line {activeStep.line}</Badge>}
          </div>

          {executionTrace && totalSteps > 0 && (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsPlayingTrace(false);
                  setCurrentTraceStep(0);
                }}
                title="Reset"
                className="h-7 w-7 p-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsPlayingTrace(false);
                  setCurrentTraceStep(Math.max(0, currentTraceStep - 1));
                }}
                disabled={currentTraceStep === 0}
                title="Previous Step"
                className="h-7 w-7 p-0"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                onClick={() => setIsPlayingTrace(!isPlayingTrace)}
                className="h-7 px-2.5 text-xs"
              >
                {isPlayingTrace ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsPlayingTrace(false);
                  setCurrentTraceStep(Math.min(totalSteps - 1, currentTraceStep + 1));
                }}
                disabled={currentTraceStep >= totalSteps - 1}
                title="Next Step"
                className="h-7 w-7 p-0"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>

        {/* Timeline Scrubber & Speed */}
        {executionTrace && totalSteps > 0 && (
          <div className="mt-3 space-y-2">
            <input
              type="range"
              aria-label="Dry run step timeline"
              min={0}
              max={totalSteps - 1}
              value={currentTraceStep}
              onChange={(e) => {
                setIsPlayingTrace(false);
                setCurrentTraceStep(Number(e.target.value));
              }}
              className="w-full accent-indigo-500"
            />
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>
                Function: <strong className="font-mono text-zinc-200">{activeStep?.functionName}</strong>
              </span>
              <label className="flex items-center gap-2">
                Speed:
                <select
                  value={playbackSpeedMs}
                  onChange={(e) => setPlaybackSpeedMs(Number(e.target.value))}
                  className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-200"
                >
                  <option value={1200}>0.5x</option>
                  <option value={650}>1x</option>
                  <option value={300}>2x</option>
                  <option value={120}>4x</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {executionTrace?.limitationNote && (
          <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
            {executionTrace.limitationNote}
          </div>
        )}
      </div>

      {/* Variable Inspector */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
          <Variable className="h-3.5 w-3.5 text-indigo-400" />
          Variable State Inspector
        </div>
        {activeStep && Object.keys(activeStep.variables).length > 0 ? (
          <div className="space-y-1.5">
            {Object.values(activeStep.variables).map((v) => (
              <div
                key={v.name}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                  v.changed
                    ? 'border-indigo-500/40 bg-indigo-500/10 text-indigo-100'
                    : 'border-zinc-800 bg-zinc-950/70 text-zinc-300'
                }`}
              >
                <div>
                  <span className="font-semibold text-sky-300">{v.name}</span>
                  <span className="ml-2 text-[10px] text-zinc-500">{v.type}</span>
                </div>
                <div className="text-right">
                  {v.previous !== undefined && v.previous !== v.current && (
                    <span className="mr-1.5 text-zinc-500 line-through">{v.previous} →</span>
                  )}
                  <span className={v.changed ? 'font-bold text-emerald-300' : 'text-zinc-200'}>
                    {v.current}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-zinc-500">
            Click <strong>Dry Run</strong> to capture real step-by-step variable mutations.
          </p>
        )}
      </div>

      {/* Call Stack & Recursion Tree */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
            <Layers className="h-3.5 w-3.5 text-purple-400" />
            Call Stack
          </div>
          {activeStep?.callStack?.length ? (
            <div className="space-y-1">
              {[...activeStep.callStack].reverse().map((frame, i) => (
                <div
                  key={`${frame.functionName}-${i}`}
                  className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-950/80 px-2.5 py-1 font-mono text-[11px]"
                >
                  <span className="text-purple-300">{frame.functionName}()</span>
                  <span className="text-zinc-500">L{frame.line}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">No active call frames.</p>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
            <GitBranch className="h-3.5 w-3.5 text-sky-400" />
            Recursion / Call Tree
          </div>
          {executionTrace?.recursionTree?.length ? (
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {executionTrace.recursionTree.slice(0, 40).map((node) => (
                <div
                  key={node.id}
                  style={{ marginLeft: `${Math.min(node.depth - 1, 6) * 12}px` }}
                  className={`rounded border px-2 py-1 font-mono text-[11px] ${
                    activeStep && node.callStep <= activeStep.stepIndex
                      ? 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                      : 'border-zinc-800 bg-zinc-950/60 text-zinc-500'
                  }`}
                >
                  {node.functionName}({node.args})
                  {node.returnValue !== undefined && (
                    <span className="ml-1 text-emerald-400">⇒ {node.returnValue}</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">Call tree appears when functions execute.</p>
          )}
        </div>
      </div>

      {/* Program Output */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
            <Terminal className="h-3.5 w-3.5 text-emerald-400" />
            Program Output
          </span>
          {effectiveResult && (
            <div className="flex items-center gap-2">
              <Badge tone={effectiveResult.success ? 'green' : 'red'}>{effectiveResult.status}</Badge>
              <span className="text-[11px] text-zinc-500">{effectiveResult.durationMs}ms</span>
              <Badge>{effectiveResult.sandboxMode}</Badge>
            </div>
          )}
        </div>

        {effectiveResult ? (
          <div className="space-y-2 font-mono text-xs">
            {effectiveResult.compileOutput && (
              <pre className="max-h-36 overflow-auto rounded-lg border border-red-500/30 bg-red-950/30 p-2.5 text-red-300">
                {effectiveResult.compileOutput}
              </pre>
            )}
            <pre className="max-h-44 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-emerald-300">
              {effectiveResult.stdout || '(no stdout)'}
            </pre>
            {effectiveResult.stderr && (
              <pre className="max-h-36 overflow-auto rounded-lg border border-amber-500/30 bg-amber-950/20 p-2.5 text-amber-300">
                {effectiveResult.stderr}
              </pre>
            )}
          </div>
        ) : (
          <p className="text-xs text-zinc-500">Click Run or Dry Run to execute code in the sandbox.</p>
        )}
      </div>
    </div>
  );
};
