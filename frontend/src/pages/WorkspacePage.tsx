import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { toast } from 'sonner';
import type {
  ASTSummary,
  CodeQualityScore,
  ComplexityReport,
  DebugReport,
  ExecutionResult,
  ExecutionTrace,
  ExplanationReport,
  MultiAgentAnalysisResult,
  OptimizationReport,
  SupportedLanguage,
} from '@codedrishti/shared';
import { useWorkspaceStore, type WorkspaceFile } from '../store/workspaceStore';
import { apiRequest, ApiClientError } from '../services/api';
import { CodeEditorPanel } from '../components/workspace/CodeEditorPanel';
import { ExecutionVisualizerPanel } from '../components/workspace/ExecutionVisualizerPanel';
import { RightIntelligencePanel } from '../components/workspace/RightIntelligencePanel';

export const WorkspacePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const projectIdParam = searchParams.get('projectId');

  const {
    projectId,
    projectTitle,
    files,
    language,
    code,
    stdin,
    level,
    languageMode,
    loadProject,
    setAST,
    setExecutionResult,
    setExecutionTrace,
    setExplanation,
    setComplexity,
    setOptimization,
    setDebugReport,
    setAgentRun,
    setActiveRightTab,
  } = useWorkspaceStore();

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  // Load project if ?projectId=... is present
  useEffect(() => {
    if (!projectIdParam) return;
    apiRequest<{
      project: { id: string; title: string; files: WorkspaceFile[] };
    }>(`/projects/${projectIdParam}`)
      .then((res) => {
        loadProject(res.project.id, res.project.title, res.project.files);
      })
      .catch((err) => {
        toast.error(err instanceof ApiClientError ? err.message : 'Failed to load project');
      });
  }, [projectIdParam, loadProject]);

  // Live debounced Tree-sitter AST parsing
  useEffect(() => {
    if (!code.trim()) return;
    const t = setTimeout(() => {
      apiRequest<{ ast: ASTSummary; qualityScore: CodeQualityScore }>('/code/parse', {
        method: 'POST',
        body: JSON.stringify({ language, code }),
      })
        .then((res) => setAST(res.ast, res.qualityScore))
        .catch(() => undefined);
    }, 750);
    return () => clearTimeout(t);
  }, [code, language, setAST]);

  const handleRun = async () => {
    setBusyAction('run');
    try {
      const res = await apiRequest<{ result: ExecutionResult }>('/code/execute', {
        method: 'POST',
        body: JSON.stringify({ language, code, stdin, projectId: projectId ?? undefined }),
      });
      setExecutionResult(res.result);
      if (res.result.success) toast.success(`Executed in ${res.result.durationMs}ms`);
      else toast.error(`Execution finished with status: ${res.result.status}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Execution failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDryRun = async () => {
    setBusyAction('dry-run');
    try {
      const res = await apiRequest<{ trace: ExecutionTrace }>('/code/dry-run', {
        method: 'POST',
        body: JSON.stringify({ language, code, stdin, projectId: projectId ?? undefined }),
      });
      setExecutionTrace(res.trace);
      setActiveRightTab('dry-run');
      toast.success(`Captured ${res.trace.totalSteps} execution steps`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Dry run failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExplainLine = async (line: number, snippet: string) => {
    setBusyAction('explain');
    setActiveRightTab('explanation');
    try {
      const res = await apiRequest<{
        ast: ASTSummary;
        qualityScore: CodeQualityScore;
        explanation: ExplanationReport;
      }>('/code/explain', {
        method: 'POST',
        body: JSON.stringify({
          language,
          code,
          stdin,
          level,
          languageMode,
          selectedLine: line,
          selectedSnippet: snippet,
          projectId: projectId ?? undefined,
        }),
      });
      setAST(res.ast, res.qualityScore);
      setExplanation(res.explanation);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Explanation failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExplainAll = async () => {
    setBusyAction('explain');
    try {
      const res = await apiRequest<{
        ast: ASTSummary;
        qualityScore: CodeQualityScore;
        explanation: ExplanationReport;
      }>('/code/explain', {
        method: 'POST',
        body: JSON.stringify({
          language,
          code,
          stdin,
          level,
          languageMode,
          projectId: projectId ?? undefined,
        }),
      });
      setAST(res.ast, res.qualityScore);
      setExplanation(res.explanation);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Explanation failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleComplexity = async () => {
    setBusyAction('complexity');
    try {
      const res = await apiRequest<{ complexity: ComplexityReport }>('/code/complexity', {
        method: 'POST',
        body: JSON.stringify({ language, code, stdin, projectId: projectId ?? undefined }),
      });
      setComplexity(res.complexity);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Complexity analysis failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOptimize = async () => {
    setBusyAction('optimize');
    try {
      const res = await apiRequest<{ optimization: OptimizationReport }>('/code/optimize', {
        method: 'POST',
        body: JSON.stringify({ language, code, stdin, projectId: projectId ?? undefined }),
      });
      setOptimization(res.optimization);
      toast.success(`Optimization status: ${res.optimization.validationStatus}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Optimization failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDebug = async () => {
    setBusyAction('debug');
    try {
      const res = await apiRequest<{ executionResult: ExecutionResult; debug: DebugReport }>(
        '/code/debug',
        {
          method: 'POST',
          body: JSON.stringify({ language, code, stdin, projectId: projectId ?? undefined }),
        }
      );
      setExecutionResult(res.executionResult);
      setDebugReport(res.debug);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Debugging failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAnalyzeAll = async () => {
    setBusyAction('analyze');
    try {
      const res = await apiRequest<{
        ast: ASTSummary;
        executionTrace?: ExecutionTrace;
        executionResult?: ExecutionResult;
        analysis: MultiAgentAnalysisResult;
      }>('/code/analyze', {
        method: 'POST',
        body: JSON.stringify({
          language,
          code,
          stdin,
          level,
          languageMode,
          includeDryRun: true,
          tasks: ['understand', 'explain', 'complexity', 'debug', 'optimize'],
          projectId: projectId ?? undefined,
        }),
      });
      setAST(res.ast, res.analysis.qualityScore ?? null);
      if (res.executionTrace) setExecutionTrace(res.executionTrace);
      else if (res.executionResult) setExecutionResult(res.executionResult);
      setAgentRun(res.analysis);
      if (res.analysis.explanation) setExplanation(res.analysis.explanation);
      if (res.analysis.complexity) setComplexity(res.analysis.complexity);
      if (res.analysis.optimization) setOptimization(res.analysis.optimization);
      if (res.analysis.debug) setDebugReport(res.analysis.debug);
      toast.success(`Multi-agent analysis completed (${res.analysis.totalTokens} tokens)`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Multi-agent analysis failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveProject = async () => {
    setBusyAction('save');
    try {
      if (projectId) {
        await apiRequest(`/projects/${projectId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            language,
            files: files.map((f) => ({
              name: f.name,
              path: f.path,
              language: f.language as SupportedLanguage,
              content: f.content,
              isEntrypoint: Boolean(f.isEntrypoint),
            })),
          }),
        });
        toast.success('Project saved');
      } else {
        const title = window.prompt('Save as project name:', projectTitle) || 'My CodeDrishti Project';
        const res = await apiRequest<{
          project: { id: string; title: string; files: WorkspaceFile[] };
        }>('/projects', {
          method: 'POST',
          body: JSON.stringify({
            title,
            language,
            files: files.map((f) => ({
              name: f.name,
              path: f.path,
              language: f.language as SupportedLanguage,
              content: f.content,
              isEntrypoint: Boolean(f.isEntrypoint),
            })),
          }),
        });
        loadProject(res.project.id, res.project.title, res.project.files);
        toast.success(`Created project "${res.project.title}"`);
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save project');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden bg-[#09090b]">
      {/* Sub-header for Panel Collapse Controls */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 bg-zinc-950 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLeftCollapsed(!leftCollapsed)}
            className="flex items-center gap-1 rounded border border-zinc-800 px-2 py-1 text-zinc-400 hover:text-white"
            title="Toggle Editor Panel"
          >
            {leftCollapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Editor</span>
          </button>
          <span className="font-medium text-zinc-300">{projectTitle}</span>
        </div>

        <button
          onClick={() => setRightCollapsed(!rightCollapsed)}
          className="flex items-center gap-1 rounded border border-zinc-800 px-2 py-1 text-zinc-400 hover:text-white"
          title="Toggle AI Intelligence Panel"
        >
          <span className="hidden sm:inline">AI Intelligence</span>
          {rightCollapsed ? <PanelRightOpen className="h-3.5 w-3.5" /> : <PanelRightClose className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* 3-Panel Responsive Resizable Split */}
      <div className="grid flex-1 overflow-hidden grid-cols-1 lg:grid-cols-12">
        {!leftCollapsed && (
          <div
            className={`h-full overflow-hidden border-r border-zinc-800 ${
              rightCollapsed ? 'lg:col-span-7' : 'lg:col-span-5'
            }`}
          >
            <CodeEditorPanel
              onRun={handleRun}
              onDryRun={handleDryRun}
              onAnalyze={handleAnalyzeAll}
              onExplainLine={handleExplainLine}
              onSaveProject={handleSaveProject}
              busyAction={busyAction}
            />
          </div>
        )}

        <div
          className={`h-full overflow-hidden border-r border-zinc-800 ${
            leftCollapsed && rightCollapsed
              ? 'lg:col-span-12'
              : leftCollapsed || rightCollapsed
              ? 'lg:col-span-5'
              : 'lg:col-span-3'
          }`}
        >
          <ExecutionVisualizerPanel />
        </div>

        {!rightCollapsed && (
          <div
            className={`h-full overflow-hidden ${
              leftCollapsed ? 'lg:col-span-7' : 'lg:col-span-4'
            }`}
          >
            <RightIntelligencePanel
              onExplainAll={handleExplainAll}
              onComplexity={handleComplexity}
              onOptimize={handleOptimize}
              onDebug={handleDebug}
              busyAction={busyAction}
            />
          </div>
        )}
      </div>
    </div>
  );
};
