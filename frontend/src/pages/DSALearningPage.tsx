import React, { useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { STARTER_TEMPLATES, type SupportedLanguage } from '@codedrishti/shared';
import { apiRequest, ApiClientError } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';

const DSA_TOPICS = [
  'Arrays',
  'Strings',
  'Linked Lists',
  'Stacks',
  'Queues',
  'HashMaps',
  'Trees',
  'Binary Search Trees',
  'Heaps',
  'Graphs',
  'Recursion',
  'Backtracking',
  'Greedy Algorithms',
  'Dynamic Programming',
  'Sorting',
  'Searching',
];

interface DSAResponse {
  topic: string;
  problemUnderstanding: string;
  bruteForceApproach: { summary: string; timeComplexity: string; spaceComplexity: string; codeSnippet: string };
  optimizedApproach: { summary: string; timeComplexity: string; spaceComplexity: string; codeSnippet: string };
  dataStructures: string[];
  algorithmSteps: string[];
  dryRunWalkthrough: string[];
  edgeCases: string[];
  interviewFollowUps: Array<{ question: string; hint: string }>;
}

export const DSALearningPage: React.FC = () => {
  const [selectedTopic, setSelectedTopic] = useState('Arrays');
  const [language, setLanguage] = useState<SupportedLanguage>('python');
  const [code, setCode] = useState(STARTER_TEMPLATES.python.code);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DSAResponse | null>(null);

  // Interactive Binary Search / Array Visualizer linked to topic
  const [vizArray] = useState([2, 5, 8, 12, 16, 23, 38, 56, 72]);
  const [vizTarget, setVizTarget] = useState(23);
  const [vizStep, setVizStep] = useState(0);

  const bsSteps = React.useMemo(() => {
    const steps: Array<{ low: number; high: number; mid: number; note: string }> = [];
    let l = 0;
    let r = vizArray.length - 1;
    while (l <= r) {
      const m = Math.floor((l + r) / 2);
      if (vizArray[m] === vizTarget) {
        steps.push({ low: l, high: r, mid: m, note: `Found ${vizTarget} at index ${m}!` });
        break;
      } else if (vizArray[m] < vizTarget) {
        steps.push({ low: l, high: r, mid: m, note: `${vizArray[m]} < ${vizTarget}, move low = ${m + 1}` });
        l = m + 1;
      } else {
        steps.push({ low: l, high: r, mid: m, note: `${vizArray[m]} > ${vizTarget}, move high = ${m - 1}` });
        r = m - 1;
      }
    }
    if (steps.length === 0 || (l > r && vizArray[steps[steps.length - 1].mid] !== vizTarget)) {
      steps.push({ low: l, high: r, mid: -1, note: `${vizTarget} not in array.` });
    }
    return steps;
  }, [vizArray, vizTarget]);

  const activeBs = bsSteps[Math.min(vizStep, bsSteps.length - 1)];

  const handleAnalyzeDSA = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ dsa: DSAResponse }>('/ai/dsa', {
        method: 'POST',
        body: JSON.stringify({ topic: selectedTopic, language, code }),
      });
      setResult(res.dsa);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'DSA breakdown failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="purple" className="mb-1">DSA Mastery Workspace</Badge>
          <h1 className="text-2xl font-bold text-white">Data Structures & Algorithms Learning Mode</h1>
          <p className="text-sm text-zinc-400">
            Compare brute-force vs optimized solutions, step through data structures, and prepare for interviews.
          </p>
        </div>
      </div>

      {/* Topic Selector */}
      <div className="flex flex-wrap gap-2">
        {DSA_TOPICS.map((t) => (
          <button
            key={t}
            onClick={() => setSelectedTopic(t)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              selectedTopic === t
                ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Code Submission + Interactive Visualizer */}
        <div className="space-y-5 lg:col-span-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-indigo-400" />
                Submit Solution ({selectedTopic})
              </CardTitle>
              <select
                value={language}
                onChange={(e) => {
                  const l = e.target.value as SupportedLanguage;
                  setLanguage(l);
                  setCode(STARTER_TEMPLATES[l].code);
                }}
                className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs"
              >
                <option value="python">Python</option>
                <option value="java">Java 21</option>
                <option value="cpp">C++</option>
                <option value="javascript">JavaScript</option>
              </select>
            </CardHeader>
            <CardContent className="space-y-3">
              <textarea
                rows={12}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-200"
              />
              <Button onClick={handleAnalyzeDSA} disabled={loading} className="w-full">
                <Sparkles className="h-4 w-4" />
                {loading ? 'Generating DSA Breakdown...' : `Analyze for ${selectedTopic}`}
              </Button>
            </CardContent>
          </Card>

          {/* Interactive Search / Pointer Visualizer */}
          <Card>
            <CardHeader>
              <CardTitle>Interactive Pointer & Search Visualizer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 text-xs">
                <span>Target:</span>
                <input
                  type="number"
                  value={vizTarget}
                  onChange={(e) => {
                    setVizTarget(Number(e.target.value));
                    setVizStep(0);
                  }}
                  className="w-20 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 font-mono text-white"
                />
                <Button size="sm" variant="secondary" onClick={() => setVizStep((s) => Math.max(0, s - 1))}>
                  Prev
                </Button>
                <Button
                  size="sm"
                  onClick={() => setVizStep((s) => Math.min(bsSteps.length - 1, s + 1))}
                >
                  Next Step
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {vizArray.map((val, idx) => {
                  const isMid = activeBs.mid === idx;
                  const inRange = idx >= activeBs.low && idx <= activeBs.high;
                  return (
                    <div
                      key={idx}
                      className={`flex h-11 w-10 flex-col items-center justify-center rounded-lg border font-mono text-xs ${
                        isMid
                          ? 'border-indigo-400 bg-indigo-500/25 text-white font-bold'
                          : inRange
                          ? 'border-zinc-700 bg-zinc-800 text-zinc-200'
                          : 'border-zinc-900 bg-zinc-950 text-zinc-600'
                      }`}
                    >
                      <span>{val}</span>
                      <span className="text-[9px] text-zinc-500">[{idx}]</span>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-sky-300">{activeBs.note}</p>
            </CardContent>
          </Card>
        </div>

        {/* Right: Structured DSA Pedagogical Breakdown */}
        <div className="space-y-4 lg:col-span-7">
          {result ? (
            <>
              <Card>
                <CardContent className="pt-5 space-y-2">
                  <Badge tone="indigo">{result.topic}</Badge>
                  <p className="text-sm text-zinc-200">{result.problemUnderstanding}</p>
                </CardContent>
              </Card>

              <div className="grid gap-4 md:grid-cols-2">
                <Card className="border-amber-500/25">
                  <CardHeader>
                    <CardTitle className="text-amber-300">Brute-Force Approach</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="font-mono text-zinc-300">
                      Time: {result.bruteForceApproach.timeComplexity} | Space: {result.bruteForceApproach.spaceComplexity}
                    </div>
                    <p className="text-zinc-400">{result.bruteForceApproach.summary}</p>
                    <pre className="max-h-40 overflow-auto rounded bg-zinc-950 p-2 font-mono text-[11px] text-zinc-300">
                      {result.bruteForceApproach.codeSnippet}
                    </pre>
                  </CardContent>
                </Card>

                <Card className="border-emerald-500/30">
                  <CardHeader>
                    <CardTitle className="text-emerald-300">Optimized Approach</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="font-mono text-emerald-300">
                      Time: {result.optimizedApproach.timeComplexity} | Space: {result.optimizedApproach.spaceComplexity}
                    </div>
                    <p className="text-zinc-300">{result.optimizedApproach.summary}</p>
                    <pre className="max-h-40 overflow-auto rounded bg-zinc-950 p-2 font-mono text-[11px] text-emerald-300">
                      {result.optimizedApproach.codeSnippet}
                    </pre>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Algorithm Steps, Edge Cases & Interview Follow-Ups</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div>
                    <strong className="text-zinc-300">Steps:</strong>
                    <ol className="mt-1 list-decimal pl-5 space-y-1 text-zinc-400">
                      {result.algorithmSteps.map((s) => <li key={s}>{s}</li>)}
                    </ol>
                  </div>
                  <div>
                    <strong className="text-zinc-300">Edge Cases:</strong>
                    <ul className="mt-1 list-disc pl-5 space-y-1 text-zinc-400">
                      {result.edgeCases.map((e) => <li key={e}>{e}</li>)}
                    </ul>
                  </div>
                  <div>
                    <strong className="text-indigo-300">Interview Follow-Up Questions:</strong>
                    <div className="mt-2 space-y-2">
                      {result.interviewFollowUps.map((f) => (
                        <div key={f.question} className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
                          <div className="font-medium text-white">{f.question}</div>
                          <div className="mt-1 text-zinc-400">Hint: {f.hint}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <Card className="p-12 text-center text-sm text-zinc-500">
              Select a DSA topic and click <strong>Analyze for {selectedTopic}</strong> to see brute-force vs. optimized comparison, dry run, and interview questions.
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
