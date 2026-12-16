import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Bug,
  Gauge,
  MessageSquare,
  Play,
  Send,
  Sparkles,
  StepForward,
  Wrench,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ExplanationLevel, LanguageMode } from '@codedrishti/shared';
import { useWorkspaceStore, type RightPanelTab } from '../../store/workspaceStore';
import { apiRequest, ApiClientError, streamTutorSSE } from '../../services/api';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface RightIntelligencePanelProps {
  onExplainAll: () => void;
  onComplexity: () => void;
  onOptimize: () => void;
  onDebug: () => void;
  busyAction: string | null;
}

const TABS: Array<{ id: RightPanelTab; label: string; icon: React.ElementType }> = [
  { id: 'explanation', label: 'Explanation', icon: Sparkles },
  { id: 'dry-run', label: 'Dry Run', icon: StepForward },
  { id: 'complexity', label: 'Complexity', icon: Gauge },
  { id: 'optimization', label: 'Optimization', icon: Zap },
  { id: 'debugging', label: 'Debugging', icon: Bug },
  { id: 'tutor', label: 'AI Tutor', icon: MessageSquare },
];

export const RightIntelligencePanel: React.FC<RightIntelligencePanelProps> = ({
  onExplainAll,
  onComplexity,
  onOptimize,
  onDebug,
  busyAction,
}) => {
  const {
    activeRightTab,
    setActiveRightTab,
    level,
    languageMode,
    setLevel,
    setLanguageMode,
    language,
    code,
    selectedLine,
    setCode,
    ast,
    qualityScore,
    explanation,
    executionTrace,
    setCurrentTraceStep,
    complexity,
    optimization,
    debugReport,
    conversationId,
    setConversationId,
  } = useWorkspaceStore();

  // AI Tutor local message state
  const [chatInput, setChatInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);

  // Optimization Playground comparison state
  const [compareInput, setCompareInput] = useState('');
  const [compareResult, setCompareResult] = useState<{
    original: { stdout: string; durationMs: number; status: string };
    optimized: { stdout: string; durationMs: number; status: string };
    outputMatched: boolean;
  } | null>(null);
  const [comparing, setComparing] = useState(false);

  const sendTutorMessage = async (promptText?: string) => {
    const text = (promptText ?? chatInput).trim();
    if (!text || streaming) return;
    if (!promptText) setChatInput('');

    setMessages((prev) => [...prev, { role: 'user', content: text }, { role: 'assistant', content: '' }]);
    setStreaming(true);

    try {
      await streamTutorSSE(
        {
          conversationId: conversationId ?? undefined,
          message: text,
          language,
          code,
          selectedLine,
          level,
          languageMode,
        },
        (evt) => {
          if (evt.type === 'meta' && evt.conversationId) {
            setConversationId(evt.conversationId);
          } else if (evt.type === 'delta' && evt.delta) {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.role === 'assistant') {
                next[next.length - 1] = { ...last, content: last.content + evt.delta };
              }
              return next;
            });
          }
        }
      );
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Tutor request failed';
      toast.error(msg);
      setMessages((prev) => {
        const next = [...prev];
        if (next[next.length - 1]?.role === 'assistant' && !next[next.length - 1].content) {
          next[next.length - 1].content = `Error: ${msg}`;
        }
        return next;
      });
    } finally {
      setStreaming(false);
    }
  };

  const runOptimizationComparison = async () => {
    if (!optimization) return;
    setComparing(true);
    try {
      const res = await apiRequest<typeof compareResult>('/code/compare', {
        method: 'POST',
        body: JSON.stringify({
          language,
          originalCode: code,
          optimizedCode: optimization.optimizedCode,
          stdin: compareInput,
        }),
      });
      setCompareResult(res);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Comparison failed');
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-zinc-950">
      {/* Tab Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-800 bg-zinc-900/70 px-2 py-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeRightTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveRightTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
                  : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Mode Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-900/30 px-3 py-2">
        <div className="flex items-center gap-2">
          <select
            aria-label="Explanation Level"
            value={level}
            onChange={(e) => setLevel(e.target.value as ExplanationLevel)}
            className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200"
          >
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
          </select>
          <select
            aria-label="Language Mode"
            value={languageMode}
            onChange={(e) => setLanguageMode(e.target.value as LanguageMode)}
            className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200"
          >
            <option value="ENGLISH">English</option>
            <option value="HINGLISH">Hinglish</option>
          </select>
        </div>

        {activeRightTab === 'explanation' && (
          <Button size="sm" onClick={onExplainAll} disabled={busyAction !== null} className="h-7 text-xs">
            {busyAction === 'explain' ? 'Explaining...' : 'Explain Code'}
          </Button>
        )}
        {activeRightTab === 'complexity' && (
          <Button size="sm" onClick={onComplexity} disabled={busyAction !== null} className="h-7 text-xs">
            {busyAction === 'complexity' ? 'Analyzing...' : 'Analyze Complexity'}
          </Button>
        )}
        {activeRightTab === 'optimization' && (
          <Button size="sm" onClick={onOptimize} disabled={busyAction !== null} className="h-7 text-xs">
            {busyAction === 'optimize' ? 'Optimizing...' : 'Optimize & Verify'}
          </Button>
        )}
        {activeRightTab === 'debugging' && (
          <Button size="sm" onClick={onDebug} disabled={busyAction !== null} className="h-7 text-xs">
            {busyAction === 'debug' ? 'Debugging...' : 'Run Debugger AI'}
          </Button>
        )}
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* EXPLANATION TAB */}
        {activeRightTab === 'explanation' && (
          <>
            {qualityScore && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">Code Quality Score</span>
                  <Badge tone={qualityScore.overall >= 75 ? 'green' : 'amber'}>
                    {qualityScore.overall}/100
                  </Badge>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-1.5 text-center text-[10px] text-zinc-400">
                  <div>Read: <strong className="text-zinc-200">{qualityScore.readability}</strong></div>
                  <div>Maint: <strong className="text-zinc-200">{qualityScore.maintainability}</strong></div>
                  <div>Comp: <strong className="text-zinc-200">{qualityScore.complexityScore}</strong></div>
                  <div>Struct: <strong className="text-zinc-200">{qualityScore.structure}</strong></div>
                  <div>Naming: <strong className="text-zinc-200">{qualityScore.namingQuality}</strong></div>
                </div>
                <p className="mt-2 text-[10px] text-zinc-500">{qualityScore.limitationsNote}</p>
              </div>
            )}

            {explanation ? (
              <div className="space-y-4">
                {explanation.selectedLineDetail && (
                  <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3.5">
                    <div className="text-xs font-semibold text-indigo-300">
                      Selected Line {explanation.selectedLineDetail.line} Focus
                    </div>
                    <p className="mt-1 text-xs text-zinc-200">
                      {explanation.selectedLineDetail.explanation}
                    </p>
                    <p className="mt-1 text-[11px] text-indigo-200/80">
                      Context: {explanation.selectedLineDetail.contextImpact}
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="purple">{explanation.algorithmPattern}</Badge>
                    {explanation.dataStructuresUsed.map((ds) => (
                      <Badge key={ds} tone="blue">{ds}</Badge>
                    ))}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-zinc-200">{explanation.overview}</p>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Line-by-Line Walkthrough
                  </h4>
                  {explanation.lineByLine.map((item) => (
                    <div
                      key={`${item.line}-${item.code}`}
                      className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-indigo-300">
                          L{item.line}
                        </span>
                        <code className="flex-1 truncate font-mono text-[11px] text-zinc-300">
                          {item.code}
                        </code>
                        {item.concept && <Badge>{item.concept}</Badge>}
                      </div>
                      <p className="mt-2 text-xs text-zinc-200">{item.explanation}</p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        <strong>Why:</strong> {item.whyNecessary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                Click <strong>Explain Code</strong> or right-click any line in the editor and choose{' '}
                <strong>Explain This Line</strong>.
              </div>
            )}
          </>
        )}

        {/* DRY RUN & AST TAB */}
        {activeRightTab === 'dry-run' && (
          <div className="space-y-4">
            {ast && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Tree-sitter AST Structure</span>
                  <Badge tone={ast.parseSuccess ? 'green' : 'red'}>
                    {ast.parseSuccess ? 'Valid Syntax' : `${ast.syntaxErrors.length} Syntax Error(s)`}
                  </Badge>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-zinc-400">
                  <div>Functions: <strong className="text-zinc-200">{ast.functions.length}</strong></div>
                  <div>Loops: <strong className="text-zinc-200">{ast.loops.length}</strong></div>
                  <div>Max Depth: <strong className="text-zinc-200">{ast.maxLoopDepth}</strong></div>
                </div>
              </div>
            )}

            {executionTrace?.steps.length ? (
              <div className="space-y-1.5">
                {executionTrace.steps.map((s) => (
                  <button
                    key={s.stepIndex}
                    onClick={() => setCurrentTraceStep(s.stepIndex)}
                    className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-left text-xs hover:border-indigo-500/40"
                  >
                    <span className="font-mono text-indigo-300">
                      #{s.stepIndex + 1} • L{s.line} ({s.functionName})
                    </span>
                    <span className="truncate max-w-[200px] font-mono text-[11px] text-zinc-400">
                      {Object.entries(s.variables)
                        .filter(([, v]) => v.changed)
                        .map(([k, v]) => `${k}=${v.current}`)
                        .join(', ') || s.event}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                Run <strong>Dry Run</strong> from the editor to inspect execution steps here.
              </div>
            )}
          </div>
        )}

        {/* COMPLEXITY TAB */}
        {activeRightTab === 'complexity' && (
          <>
            {complexity ? (
              <div className="space-y-4">
                {complexity.uncertaintyWarning && (
                  <div className="flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{complexity.uncertaintyWarning}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                    <div className="text-[11px] text-zinc-400">Time Complexity</div>
                    <div className="mt-1 font-mono text-lg font-bold text-indigo-300">
                      {complexity.timeComplexity.worst}
                    </div>
                    <div className="mt-2 space-y-0.5 text-[11px] text-zinc-400">
                      <div>Best: <span className="font-mono text-zinc-200">{complexity.timeComplexity.best}</span></div>
                      <div>Avg: <span className="font-mono text-zinc-200">{complexity.timeComplexity.average}</span></div>
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                    <div className="text-[11px] text-zinc-400">Space Complexity</div>
                    <div className="mt-1 font-mono text-lg font-bold text-purple-300">
                      {complexity.spaceComplexity.auxiliary}
                    </div>
                    <div className="mt-2 space-y-0.5 text-[11px] text-zinc-400">
                      <div>Total: <span className="font-mono text-zinc-200">{complexity.spaceComplexity.total}</span></div>
                      <div>Stack: <span className="font-mono text-zinc-200">{complexity.spaceComplexity.recursionStack}</span></div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Reasoning & Deterministic Signals</span>
                    <Badge tone={complexity.confidence === 'HIGH' ? 'green' : 'amber'}>
                      {complexity.confidence} Confidence
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-300">{complexity.explanation}</p>
                  <div className="pt-2 text-[11px] text-zinc-400">
                    <strong>Assumptions:</strong>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {complexity.assumptions.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                Click <strong>Analyze Complexity</strong> to combine Tree-sitter loop/recursion analysis with AI reasoning.
              </div>
            )}
          </>
        )}

        {/* OPTIMIZATION TAB */}
        {activeRightTab === 'optimization' && (
          <>
            {optimization ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {optimization.originalComplexity} → <span className="text-emerald-400">{optimization.optimizedComplexity}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Space: {optimization.originalSpace} → {optimization.optimizedSpace}
                    </div>
                  </div>
                  <Badge
                    tone={
                      optimization.validationStatus === 'VERIFIED'
                        ? 'green'
                        : optimization.validationStatus === 'PARTIALLY_VERIFIED'
                        ? 'amber'
                        : 'red'
                    }
                  >
                    {optimization.validationStatus}
                  </Badge>
                </div>

                <p className="text-xs text-zinc-300">{optimization.validationSummary}</p>
                <p className="text-xs leading-relaxed text-zinc-400">{optimization.explanation}</p>

                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">Optimized Implementation</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setCode(optimization.optimizedCode);
                        toast.success('Applied optimized code to editor');
                      }}
                      className="h-7 text-[11px]"
                    >
                      Apply to Editor
                    </Button>
                  </div>
                  <pre className="max-h-56 overflow-auto font-mono text-[11px] text-emerald-300">
                    {optimization.optimizedCode}
                  </pre>
                </div>

                {/* Automated Test Results */}
                {optimization.testResults.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-zinc-300">Equivalence Test Results</div>
                    {optimization.testResults.map((tr) => (
                      <div
                        key={tr.name}
                        className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs"
                      >
                        <span>{tr.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-zinc-500">
                            {tr.originalTimeMs}ms → {tr.optimizedTimeMs}ms
                          </span>
                          <Badge tone={tr.matched ? 'green' : 'red'}>
                            {tr.matched ? 'Matched' : 'Mismatch'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Side-by-Side Playground */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
                  <div className="text-xs font-semibold text-white">Optimization Playground</div>
                  <textarea
                    rows={2}
                    value={compareInput}
                    onChange={(e) => setCompareInput(e.target.value)}
                    placeholder="Enter identical stdin to benchmark original vs optimized..."
                    className="w-full rounded border border-zinc-800 bg-zinc-950 p-2 font-mono text-xs text-zinc-200"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={runOptimizationComparison}
                    disabled={comparing}
                  >
                    <Play className="h-3.5 w-3.5" /> {comparing ? 'Comparing...' : 'Run Side-by-Side'}
                  </Button>
                  {compareResult && (
                    <div className="grid grid-cols-2 gap-2 pt-2 font-mono text-[11px]">
                      <div className="rounded border border-zinc-800 bg-zinc-950 p-2">
                        <div className="text-zinc-400">Original ({compareResult.original.durationMs}ms)</div>
                        <pre className="mt-1 text-zinc-200">{compareResult.original.stdout || '(empty)'}</pre>
                      </div>
                      <div className="rounded border border-zinc-800 bg-zinc-950 p-2">
                        <div className="text-emerald-400">Optimized ({compareResult.optimized.durationMs}ms)</div>
                        <pre className="mt-1 text-emerald-300">{compareResult.optimized.stdout || '(empty)'}</pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                Click <strong>Optimize & Verify</strong> to generate an improved solution and verify semantic equivalence with real tests.
              </div>
            )}
          </>
        )}

        {/* DEBUGGING TAB */}
        {activeRightTab === 'debugging' && (
          <>
            {debugReport ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5">
                  <p className="text-xs leading-relaxed text-zinc-200">{debugReport.summary}</p>
                </div>

                {debugReport.issues.map((issue, idx) => (
                  <div
                    key={`${issue.line}-${idx}`}
                    className={`rounded-xl border p-3.5 ${
                      issue.confirmed
                        ? 'border-red-500/40 bg-red-500/10'
                        : 'border-amber-500/30 bg-amber-500/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={issue.confirmed ? 'red' : 'amber'}>
                        {issue.confirmed ? 'Confirmed Error' : 'Logical Candidate'} • {issue.category}
                      </Badge>
                      <span className="font-mono text-xs text-zinc-300">Line {issue.line}</span>
                    </div>
                    <p className="mt-2 text-xs font-medium text-white">{issue.description}</p>
                    <p className="mt-1 text-[11px] text-zinc-300">
                      <strong>Root cause:</strong> {issue.rootCause}
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-300">
                      <strong>Fix:</strong> {issue.suggestedFix}
                    </p>
                  </div>
                ))}

                {debugReport.correctedCode && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">Suggested Patch</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setCode(debugReport.correctedCode!);
                          toast.success('Applied suggested fix');
                        }}
                        className="h-7 text-[11px]"
                      >
                        <Wrench className="h-3 w-3" /> Apply Fix
                      </Button>
                    </div>
                    <pre className="max-h-48 overflow-auto font-mono text-[11px] text-emerald-300">
                      {debugReport.correctedCode}
                    </pre>
                  </div>
                )}

                {debugReport.edgeCasesToTest.length > 0 && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 text-xs">
                    <div className="font-semibold text-zinc-300">Recommended Edge Cases</div>
                    <ul className="mt-1.5 list-disc pl-4 space-y-1 text-zinc-400">
                      {debugReport.edgeCasesToTest.map((ec) => (
                        <li key={ec}>{ec}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                Click <strong>Run Debugger AI</strong> to diagnose compiler, runtime, and logical edge-case bugs.
              </div>
            )}
          </>
        )}

        {/* AI TUTOR TAB */}
        {activeRightTab === 'tutor' && (
          <div className="flex h-full flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Why is this loop necessary?',
                  'What happens if n = 0?',
                  'Can we optimize this with a HashMap?',
                  'Explain this in Hinglish',
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => sendTutorMessage(q)}
                    className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-indigo-500/40 hover:text-white"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {messages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                    <Bot className="mx-auto mb-2 h-6 w-6 text-indigo-400" />
                    Ask anything about your code{selectedLine ? ` (currently focused on Line ${selectedLine})` : ''}.
                  </div>
                ) : (
                  messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 text-xs leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'ml-6 border border-indigo-500/30 bg-indigo-500/15 text-indigo-100'
                          : 'mr-4 border border-zinc-800 bg-zinc-900/70 text-zinc-200'
                      }`}
                    >
                      {m.content || (streaming ? 'Thinking...' : '')}
                    </div>
                  ))
                )}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendTutorMessage();
              }}
              className="sticky bottom-0 flex gap-2 border-t border-zinc-800 bg-zinc-950 pt-3"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  selectedLine
                    ? `Ask about Line ${selectedLine} or the algorithm...`
                    : 'Ask the AI Coding Tutor...'
                }
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={streaming}>
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
