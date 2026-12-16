import React, { useEffect, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import {
  Copy,
  Download,
  FilePlus2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  StepForward,
  SunMoon,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type { SupportedLanguage } from '@codedrishti/shared';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Button } from '../ui/Button';

interface CodeEditorPanelProps {
  onRun: () => void;
  onDryRun: () => void;
  onAnalyze: () => void;
  onExplainLine: (line: number, snippet: string) => void;
  onSaveProject: () => void;
  busyAction: string | null;
}

const MONACO_LANG_MAP: Record<SupportedLanguage, string> = {
  java: 'java',
  python: 'python',
  cpp: 'cpp',
  javascript: 'javascript',
};

export const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({
  onRun,
  onDryRun,
  onAnalyze,
  onExplainLine,
  onSaveProject,
  busyAction,
}) => {
  const {
    files,
    activeFileId,
    language,
    code,
    stdin,
    selectedLine,
    editorTheme,
    executionTrace,
    currentTraceStep,
    ast,
    setLanguage,
    setCode,
    setStdin,
    setSelectedLine,
    setEditorTheme,
    selectFile,
    addFile,
    resetCode,
  } = useWorkspaceStore();

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [autoSave, setAutoSave] = useState(false);
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const decorationsRef = useRef<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    editor.onDidChangeCursorPosition((e) => {
      setSelectedLine(e.position.lineNumber);
    });

    editor.addAction({
      id: 'codedrishti-explain-line',
      label: 'CodeDrishti: Explain This Line',
      contextMenuGroupId: 'navigation',
      run: (ed) => {
        const pos = ed.getPosition();
        if (!pos) return;
        const lineContent = ed.getModel()?.getLineContent(pos.lineNumber) ?? '';
        onExplainLine(pos.lineNumber, lineContent);
      },
    });

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRun();
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyA, () => {
      onAnalyze();
    });
  };

  // Highlight active dry-run step line + AST syntax error lines
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const decs: Monaco.editor.IModelDeltaDecoration[] = [];
    const activeStep = executionTrace?.steps[currentTraceStep];
    if (activeStep && activeStep.line > 0) {
      decs.push({
        range: new monaco.Range(activeStep.line, 1, activeStep.line, 1),
        options: {
          isWholeLine: true,
          className: 'monaco-highlighted-line',
        },
      });
      editor.revealLineInCenterIfOutsideViewport(activeStep.line);
    }

    for (const err of ast?.syntaxErrors ?? []) {
      if (err.line > 0) {
        decs.push({
          range: new monaco.Range(err.line, 1, err.line, 1),
          options: {
            isWholeLine: true,
            className: 'monaco-error-line',
            hoverMessage: { value: err.message },
          },
        });
      }
    }

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, decs);
  }, [executionTrace, currentTraceStep, ast]);

  // Auto-save debounce when enabled
  useEffect(() => {
    if (!autoSave) return;
    const t = setTimeout(() => {
      onSaveProject();
    }, 3500);
    return () => clearTimeout(t);
  }, [code, autoSave]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    toast.success('Source code copied');
  };

  const handleDownload = () => {
    const active = files.find((f) => f.id === activeFileId);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = active?.name || `code.${language === 'python' ? 'py' : language === 'javascript' ? 'js' : language}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    let detected: SupportedLanguage = language;
    if (file.name.endsWith('.java')) detected = 'java';
    else if (file.name.endsWith('.py')) detected = 'python';
    else if (file.name.endsWith('.cpp') || file.name.endsWith('.cc')) detected = 'cpp';
    else if (file.name.endsWith('.js')) detected = 'javascript';
    addFile(file.name, detected, text);
    toast.success(`Loaded ${file.name}`);
  };

  const handleNewFile = () => {
    const name = window.prompt('New file name (e.g. Solution.py, Main.java):');
    if (!name) return;
    addFile(name.trim(), language);
  };

  const handleFormat = () => {
    editorRef.current?.getAction('editor.action.formatDocument')?.run();
  };

  return (
    <div
      className={`flex h-full flex-col bg-zinc-950 ${
        isFullscreen ? 'fixed inset-0 z-50' : ''
      }`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/70 px-3 py-2">
        <div className="flex items-center gap-2">
          <select
            aria-label="Programming Language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-100 focus:border-indigo-500 focus:outline-none"
          >
            <option value="python">Python 3</option>
            <option value="java">Java 21</option>
            <option value="cpp">C++ 20 (GCC)</option>
            <option value="javascript">JavaScript (Node)</option>
          </select>

          <button
            onClick={handleNewFile}
            title="New File"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Upload File"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleUpload} />
          <button
            onClick={handleDownload}
            title="Download File"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleCopy}
            title="Copy Code"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={resetCode}
            title="Reset to Starter Template"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setEditorTheme(editorTheme === 'vs-dark' ? 'hc-black' : 'vs-dark')}
            title="Toggle Editor Theme"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <SunMoon className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            title="Toggle Fullscreen"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-[11px] text-zinc-400">
            <input
              type="checkbox"
              checked={autoSave}
              onChange={(e) => setAutoSave(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900"
            />
            Auto-save
          </label>
          <Button variant="ghost" size="sm" onClick={handleFormat} className="h-7 px-2 text-[11px]">
            Format
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={onSaveProject}
            disabled={busyAction === 'save'}
            className="h-7 px-2.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </Button>
        </div>
      </div>

      {/* File Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-800 bg-zinc-900/40 px-2 py-1">
        {files.map((f) => (
          <button
            key={f.id}
            onClick={() => selectFile(f.id)}
            className={`rounded px-2.5 py-1 font-mono text-xs transition ${
              f.id === activeFileId
                ? 'bg-zinc-800 text-indigo-300 border border-zinc-700'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            {f.name}
          </button>
        ))}
        {selectedLine && (
          <button
            onClick={() => {
              const lineText = code.split(/\r?\n/)[selectedLine - 1] ?? '';
              onExplainLine(selectedLine, lineText);
            }}
            className="ml-auto rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20"
          >
            Explain Line {selectedLine}
          </button>
        )}
      </div>

      {/* Monaco Editor */}
      <div className="min-h-[300px] flex-1">
        <Editor
          height="100%"
          language={MONACO_LANG_MAP[language]}
          theme={editorTheme}
          value={code}
          onChange={(val) => setCode(val ?? '')}
          onMount={handleMount}
          options={{
            fontSize: 13,
            fontFamily: 'JetBrains Mono, Fira Code, monospace',
            minimap: { enabled: false },
            automaticLayout: true,
            scrollBeyondLastLine: false,
            lineNumbers: 'on',
            tabSize: 4,
            wordWrap: 'on',
            padding: { top: 10 },
          }}
        />
      </div>

      {/* Custom Stdin & Primary Action Bar */}
      <div className="border-t border-zinc-800 bg-zinc-900/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Custom Input (stdin)
          </span>
          <span className="text-[10px] text-zinc-500">Ctrl+Enter: Run | Ctrl+Shift+A: Analyze</span>
        </div>
        <textarea
          rows={2}
          value={stdin}
          onChange={(e) => setStdin(e.target.value)}
          placeholder="Enter stdin test input here..."
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2 font-mono text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
        />

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={onRun}
            disabled={busyAction !== null}
            className="gap-1.5"
          >
            <Play className="h-3.5 w-3.5 text-emerald-400" />
            {busyAction === 'run' ? 'Running...' : 'Run'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={onDryRun}
            disabled={busyAction !== null}
            className="gap-1.5"
          >
            <StepForward className="h-3.5 w-3.5 text-sky-400" />
            {busyAction === 'dry-run' ? 'Tracing...' : 'Dry Run'}
          </Button>
          <Button
            size="sm"
            onClick={onAnalyze}
            disabled={busyAction !== null}
            className="ml-auto gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {busyAction === 'analyze' ? 'Analyzing...' : 'Analyze All'}
          </Button>
        </div>
      </div>
    </div>
  );
};
