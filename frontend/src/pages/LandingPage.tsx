import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Bot,
  Bug,
  CheckCircle2,
  ChevronDown,
  Code2,
  Cpu,
  Gauge,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

const FEATURES = [
  {
    icon: Code2,
    title: 'Line-by-Line & Selected-Line AI Tutor',
    desc: 'Switch seamlessly between Beginner, Intermediate, and Advanced modes in English or Hinglish. Click any line to explain it in full program context.',
  },
  {
    icon: Activity,
    title: 'Real Execution-Based Dry Run',
    desc: 'Powered by JDI, sys.settrace, Node Inspector, and GDB/MI. Step forward/backward through real variable mutations, call stacks, and recursion trees.',
  },
  {
    icon: Gauge,
    title: 'Hybrid AST + AI Complexity Analyzer',
    desc: 'Tree-sitter extracts loop depth, halving patterns, and recursion fan-out before the AI explains best/average/worst bounds with honest uncertainty flags.',
  },
  {
    icon: Zap,
    title: 'Verified Algorithm Optimizer',
    desc: 'Generates optimized implementations, compiles both versions, runs edge-case tests in isolated sandboxes, and marks optimizations Verified only when outputs match.',
  },
  {
    icon: Bug,
    title: 'Diagnostics-First AI Debugger',
    desc: 'Combines compiler diagnostics, runtime exceptions, AST syntax errors, and trace anomalies—distinguishing confirmed bugs from logical candidates.',
  },
  {
    icon: ShieldCheck,
    title: 'Isolated Docker Execution Engine',
    desc: 'Compiles and executes Java 21, Python 3, GCC C++, and Node.js inside network-isolated, non-root, resource-capped containers with custom stdin.',
  },
];

const AGENTS = [
  { name: 'Orchestrator Agent', role: 'Conditional LangGraph routing & parallel execution' },
  { name: 'Code Understanding Agent', role: 'AST symbol & control-flow synthesis' },
  { name: 'Explanation Agent', role: 'Line-by-line & context-aware pedagogy' },
  { name: 'Dry Run Engine', role: 'Real debugger trace capture & delta tracking' },
  { name: 'Complexity Agent', role: 'Deterministic loop/recurrence + Big-O reasoning' },
  { name: 'Optimization Agent', role: 'Bottleneck refactor + equivalence test harness' },
  { name: 'Debugging Agent', role: 'Root-cause diagnostics & patch generation' },
  { name: 'Validation Agent', role: 'Line-number bounds & schema verification' },
];

const FAQS = [
  {
    q: 'How is CodeDrishti different from a standard AI code chatbot?',
    a: 'Standard chatbots guess code behavior from text alone. CodeDrishti parses real Tree-sitter ASTs, executes code inside isolated Docker sandboxes, captures genuine debugger dry-run traces, and compiles/tests optimized code against edge cases before marking it Verified.',
  },
  {
    q: 'Which programming languages are supported?',
    a: 'Java 21 (with JDI tracing), Python 3 (with sys.settrace), C++20 via GCC (with GDB/MI), and JavaScript via Node.js (with Inspector Protocol).',
  },
  {
    q: 'Can beginners learn in simple language or Hinglish?',
    a: 'Yes! Both the Explanation Agent and the Interactive AI Coding Tutor support Beginner, Intermediate, and Advanced depths, plus English and Hinglish language modes.',
  },
  {
    q: 'Is it safe to run untrusted or buggy code?',
    a: 'All code runs inside dedicated worker infrastructure with non-root containers, disabled networking (--network=none), memory/CPU/PID limits, and strict timeouts.',
  },
];

const PREVIEW_STEPS = [
  { line: 4, vars: 'nums=[2,7,11,15], target=9, seen={}', note: 'Initialize HashMap for O(1) complement lookups' },
  { line: 5, vars: 'i=0, complement=7', note: 'Check if 7 exists in seen -> false; store seen[2]=0' },
  { line: 6, vars: 'i=1, complement=2', note: 'Check if 2 exists in seen -> true! Return [0, 1]' },
];

export const LandingPage: React.FC = () => {
  const [previewStep, setPreviewStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* 1. Navbar */}
      <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-md shadow-indigo-500/25">
              <Sparkles className="h-4 w-4 text-white" />
            </span>
            <div>
              <span className="text-base font-bold tracking-tight text-white">CodeDrishti</span>
              <span className="ml-2 hidden rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300 sm:inline">
                v1.0
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm text-zinc-400 md:flex">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
            <a href="#agents" className="hover:text-white transition-colors">AI Agents</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm">Sign In</Button>
            </Link>
            <Link to="/signup">
              <Button size="sm">Start Coding</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden border-b border-zinc-800/60 pt-20 pb-24">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.16),_transparent_55%)]" />
        <div className="relative mx-auto max-w-7xl px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <Badge tone="indigo" className="mb-6">
              <Bot className="h-3.5 w-3.5" />
              Agentic AI + Tree-sitter AST + Real Debugger Traces
            </Badge>

            <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
              Understand Every Line.{' '}
              <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-sky-400 bg-clip-text text-transparent">
                Master Every Algorithm.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base text-zinc-400 sm:text-lg">
              Your intelligent AI coding companion that explains, executes, visualizes, debugs and
              optimizes code. Don&apos;t just write code—understand every line.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link to="/signup">
                <Button size="lg" className="gap-2">
                  Start Coding <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#features">
                <Button variant="outline" size="lg">
                  Explore Features
                </Button>
              </a>
            </div>
          </motion.div>

          {/* 3 & 4. Interactive Code Editor & Dry Run Preview */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="mx-auto mt-14 max-w-5xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-left shadow-2xl shadow-indigo-950/25"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/80 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-red-500/70" />
                <span className="h-3 w-3 rounded-full bg-amber-500/70" />
                <span className="h-3 w-3 rounded-full bg-emerald-500/70" />
                <span className="ml-3 font-mono text-xs text-zinc-400">Main.java — CodeDrishti Workspace Preview</span>
              </div>
              <div className="flex items-center gap-2">
                {PREVIEW_STEPS.map((s, idx) => (
                  <button
                    key={s.line}
                    onClick={() => setPreviewStep(idx)}
                    className={`rounded px-2 py-1 font-mono text-xs transition ${
                      previewStep === idx
                        ? 'bg-indigo-600 text-white'
                        : 'bg-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    Step {idx + 1} (L{s.line})
                  </button>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-12">
              <div className="border-b border-zinc-800 p-5 font-mono text-xs leading-6 md:col-span-7 md:border-b-0 md:border-r">
                {[
                  'public static int[] twoSum(int[] nums, int target) {',
                  '    Map<Integer, Integer> seen = new HashMap<>();',
                  '    for (int i = 0; i < nums.length; i++) {',
                  '        int complement = target - nums[i];',
                  '        if (seen.containsKey(complement))',
                  '            return new int[] { seen.get(complement), i };',
                  '        seen.put(nums[i], i);',
                  '    }',
                  '    return new int[] { -1, -1 };',
                  '}',
                ].map((line, i) => {
                  const lineNo = i + 1;
                  const active = PREVIEW_STEPS[previewStep].line === lineNo;
                  return (
                    <div
                      key={lineNo}
                      className={`flex gap-4 rounded px-2 ${
                        active ? 'bg-indigo-500/20 border-l-2 border-indigo-400 text-white' : 'text-zinc-400'
                      }`}
                    >
                      <span className="w-5 select-none text-right text-zinc-600">{lineNo}</span>
                      <span className="whitespace-pre">{line}</span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-4 bg-zinc-900/40 p-5 md:col-span-5">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                    Live Execution State
                  </div>
                  <div className="mt-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-emerald-300">
                    {PREVIEW_STEPS[previewStep].vars}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                    Line Explanation (Context-Aware)
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    {PREVIEW_STEPS[previewStep].note}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-800 pt-3 text-xs text-zinc-400">
                  <span>Complexity: <strong className="text-sky-400">O(n)</strong> time / <strong className="text-sky-400">O(n)</strong> space</span>
                  <Badge tone="green">Verified</Badge>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 5. Feature Showcase */}
      <section id="features" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-12 max-w-2xl">
          <Badge tone="purple">Platform Capabilities</Badge>
          <h2 className="mt-3 text-3xl font-bold text-white">
            Built for Deep Understanding, Not Shallow Snippets
          </h2>
          <p className="mt-3 text-sm text-zinc-400">
            Every workflow combines deterministic compiler/AST tooling, isolated execution, and
            structured multi-agent AI reasoning.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 transition hover:border-indigo-500/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-white">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. How It Works & 7. Supported Languages */}
      <section id="how-it-works" className="border-y border-zinc-800/70 bg-zinc-950/60 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <Badge tone="blue">Architecture Pipeline</Badge>
              <h2 className="mt-3 text-3xl font-bold text-white">How CodeDrishti Works</h2>
              <div className="mt-8 space-y-5">
                {[
                  ['01', 'Parse with Tree-sitter', 'Builds exact language-aware ASTs, extracts loops, functions, calls, and syntax error positions.'],
                  ['02', 'Execute & Trace in Sandbox', 'Compiles and runs inside non-root network-isolated containers while capturing debugger steps.'],
                  ['03', 'Orchestrate LangGraph Agents', 'Routes Explanation, Complexity, Optimization, and Debugging agents in parallel.'],
                  ['04', 'Verify & Tutor', 'Validates optimizations via real test runs and lets you ask context-aware follow-up questions.'],
                ].map(([num, title, desc]) => (
                  <div key={num} className="flex gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 font-mono text-xs font-bold text-indigo-300">
                      {num}
                    </span>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-400">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <Badge tone="indigo">Multi-Language Engine</Badge>
              <h2 className="mt-3 text-3xl font-bold text-white">Supported Languages & Tracers</h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {[
                  { lang: 'Java 21', detail: 'javac + OpenJDK 21 + JDI/JDWP stepping', tag: 'Static + OOP' },
                  { lang: 'Python 3', detail: 'CPython 3 + sys.settrace frame snapshots', tag: 'DSA Favorite' },
                  { lang: 'C++ 20', detail: 'GCC g++ -g + GDB/MI variable inspection', tag: 'Competitive' },
                  { lang: 'JavaScript', detail: 'Node.js 22 + V8 Inspector Debugger', tag: 'Full Stack' },
                ].map((item) => (
                  <div key={item.lang} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-white">{item.lang}</span>
                      <Badge>{item.tag}</Badge>
                    </div>
                    <p className="mt-2 text-xs text-zinc-400">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. AI Agents Section */}
      <section id="agents" className="mx-auto max-w-7xl px-6 py-20">
        <div className="text-center">
          <Badge tone="purple">LangGraph Multi-Agent Orchestration</Badge>
          <h2 className="mt-3 text-3xl font-bold text-white">8 Specialized Engineering Agents</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-zinc-400">
            Conditional routing runs only the agents you need, tracks token usage and latency, and
            validates every response against strict Zod schemas.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AGENTS.map((a) => (
            <div key={a.name} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="flex items-center gap-2 text-indigo-300">
                <Cpu className="h-4 w-4" />
                <span className="text-sm font-semibold text-white">{a.name}</span>
              </div>
              <p className="mt-2 text-xs text-zinc-400">{a.role}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 9. Benefits */}
      <section className="border-t border-zinc-800/70 bg-zinc-950/60 py-16">
        <div className="mx-auto grid max-w-7xl gap-6 px-6 md:grid-cols-3">
          {[
            ['For CS Students & Beginners', 'Grasp loops, recursion, and memory flow in Beginner English or Hinglish with zero guesswork.'],
            ['For Interview Candidates', 'Compare brute-force vs optimized solutions, practice generated interview follow-ups, and verify edge cases.'],
            ['For Software Developers', 'Audit code quality scores, diagnose tricky bugs, and inspect GitHub repository files safely.'],
          ].map(([title, desc]) => (
            <div key={title} className="flex gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <h4 className="text-sm font-semibold text-white">{title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 10. FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-6 py-20">
        <h2 className="text-center text-3xl font-bold text-white">Frequently Asked Questions</h2>
        <div className="mt-8 space-y-3">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="rounded-xl border border-zinc-800 bg-zinc-900/50">
              <button
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="flex w-full items-center justify-between p-4 text-left text-sm font-medium text-white"
              >
                {item.q}
                <ChevronDown
                  className={`h-4 w-4 text-zinc-400 transition-transform ${
                    openFaq === idx ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaq === idx && (
                <div className="border-t border-zinc-800/80 px-4 py-3 text-xs leading-relaxed text-zinc-400">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 11. Footer */}
      <footer className="border-t border-zinc-800 bg-zinc-950 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-xs text-zinc-500 sm:flex-row">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-indigo-400" />
            <span>CodeDrishti — Understand Code. Visualize Logic. Optimize Performance.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hover:text-zinc-300">Login</Link>
            <Link to="/signup" className="hover:text-zinc-300">Sign Up</Link>
            <a href="/api/docs" className="hover:text-zinc-300">OpenAPI Docs</a>
          </div>
        </div>
      </footer>
    </div>
  );
};
