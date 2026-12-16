import { create } from 'zustand';
import {
  STARTER_TEMPLATES,
  type ASTSummary,
  type CodeQualityScore,
  type ComplexityReport,
  type DebugReport,
  type ExecutionResult,
  type ExecutionTrace,
  type ExplanationLevel,
  type ExplanationReport,
  type LanguageMode,
  type MultiAgentAnalysisResult,
  type OptimizationReport,
  type SupportedLanguage,
} from '@codedrishti/shared';

export interface WorkspaceFile {
  id: string;
  name: string;
  path: string;
  language: SupportedLanguage;
  content: string;
  isEntrypoint?: boolean;
}

export type RightPanelTab =
  | 'explanation'
  | 'dry-run'
  | 'complexity'
  | 'optimization'
  | 'debugging'
  | 'tutor';

interface WorkspaceState {
  projectId: string | null;
  projectTitle: string;
  files: WorkspaceFile[];
  activeFileId: string;
  language: SupportedLanguage;
  code: string;
  stdin: string;
  level: ExplanationLevel;
  languageMode: LanguageMode;
  selectedLine: number | undefined;
  activeRightTab: RightPanelTab;
  editorTheme: 'vs-dark' | 'hc-black';

  // Live results
  ast: ASTSummary | null;
  qualityScore: CodeQualityScore | null;
  executionResult: ExecutionResult | null;
  executionTrace: ExecutionTrace | null;
  currentTraceStep: number;
  isPlayingTrace: boolean;
  playbackSpeedMs: number;
  explanation: ExplanationReport | null;
  complexity: ComplexityReport | null;
  optimization: OptimizationReport | null;
  debugReport: DebugReport | null;
  agentRun: MultiAgentAnalysisResult | null;
  conversationId: string | null;

  // Actions
  setLanguage: (lang: SupportedLanguage) => void;
  setCode: (code: string) => void;
  setStdin: (stdin: string) => void;
  setLevel: (level: ExplanationLevel) => void;
  setLanguageMode: (mode: LanguageMode) => void;
  setSelectedLine: (line: number | undefined) => void;
  setActiveRightTab: (tab: RightPanelTab) => void;
  setEditorTheme: (theme: 'vs-dark' | 'hc-black') => void;
  loadProject: (id: string, title: string, files: WorkspaceFile[]) => void;
  selectFile: (fileId: string) => void;
  addFile: (name: string, language: SupportedLanguage, content?: string) => void;
  resetCode: () => void;
  setAST: (ast: ASTSummary | null, qualityScore?: CodeQualityScore | null) => void;
  setExecutionResult: (result: ExecutionResult | null) => void;
  setExecutionTrace: (trace: ExecutionTrace | null) => void;
  setCurrentTraceStep: (step: number) => void;
  setIsPlayingTrace: (playing: boolean) => void;
  setPlaybackSpeedMs: (ms: number) => void;
  setExplanation: (exp: ExplanationReport | null) => void;
  setComplexity: (comp: ComplexityReport | null) => void;
  setOptimization: (opt: OptimizationReport | null) => void;
  setDebugReport: (dbg: DebugReport | null) => void;
  setAgentRun: (run: MultiAgentAnalysisResult | null) => void;
  setConversationId: (id: string | null) => void;
}

const initialTemplate = STARTER_TEMPLATES.python;

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  projectId: null,
  projectTitle: 'Untitled Scratchpad',
  files: [
    {
      id: 'default-1',
      name: initialTemplate.filename,
      path: initialTemplate.filename,
      language: 'python',
      content: initialTemplate.code,
      isEntrypoint: true,
    },
  ],
  activeFileId: 'default-1',
  language: 'python',
  code: initialTemplate.code,
  stdin: initialTemplate.defaultStdin,
  level: 'INTERMEDIATE',
  languageMode: 'ENGLISH',
  selectedLine: undefined,
  activeRightTab: 'explanation',
  editorTheme: 'vs-dark',

  ast: null,
  qualityScore: null,
  executionResult: null,
  executionTrace: null,
  currentTraceStep: 0,
  isPlayingTrace: false,
  playbackSpeedMs: 650,
  explanation: null,
  complexity: null,
  optimization: null,
  debugReport: null,
  agentRun: null,
  conversationId: null,

  setLanguage: (lang) => {
    const tpl = STARTER_TEMPLATES[lang];
    const activeId = get().activeFileId;
    set((state) => ({
      language: lang,
      code: tpl.code,
      stdin: tpl.defaultStdin,
      executionResult: null,
      executionTrace: null,
      currentTraceStep: 0,
      isPlayingTrace: false,
      explanation: null,
      complexity: null,
      optimization: null,
      debugReport: null,
      files: state.files.map((f) =>
        f.id === activeId
          ? { ...f, language: lang, name: tpl.filename, path: tpl.filename, content: tpl.code }
          : f
      ),
    }));
  },

  setCode: (code) =>
    set((state) => ({
      code,
      files: state.files.map((f) => (f.id === state.activeFileId ? { ...f, content: code } : f)),
    })),

  setStdin: (stdin) => set({ stdin }),
  setLevel: (level) => set({ level }),
  setLanguageMode: (languageMode) => set({ languageMode }),
  setSelectedLine: (selectedLine) => set({ selectedLine }),
  setActiveRightTab: (activeRightTab) => set({ activeRightTab }),
  setEditorTheme: (editorTheme) => set({ editorTheme }),

  loadProject: (id, title, files) => {
    const entry = files.find((f) => f.isEntrypoint) ?? files[0];
    set({
      projectId: id,
      projectTitle: title,
      files,
      activeFileId: entry?.id ?? '',
      language: entry?.language ?? 'python',
      code: entry?.content ?? '',
      stdin: STARTER_TEMPLATES[entry?.language ?? 'python'].defaultStdin,
      executionResult: null,
      executionTrace: null,
      currentTraceStep: 0,
      isPlayingTrace: false,
      explanation: null,
      complexity: null,
      optimization: null,
      debugReport: null,
    });
  },

  selectFile: (fileId) => {
    const target = get().files.find((f) => f.id === fileId);
    if (!target) return;
    set({
      activeFileId: target.id,
      language: target.language,
      code: target.content,
    });
  },

  addFile: (name, language, content) => {
    const id = `file-${Date.now()}`;
    const text = content ?? STARTER_TEMPLATES[language].code;
    set((state) => ({
      files: [...state.files, { id, name, path: name, language, content: text }],
      activeFileId: id,
      language,
      code: text,
    }));
  },

  resetCode: () => {
    const tpl = STARTER_TEMPLATES[get().language];
    get().setCode(tpl.code);
    set({ stdin: tpl.defaultStdin });
  },

  setAST: (ast, qualityScore = null) => set({ ast, qualityScore }),
  setExecutionResult: (executionResult) => set({ executionResult }),
  setExecutionTrace: (executionTrace) => set({ executionTrace, currentTraceStep: 0, isPlayingTrace: false }),
  setCurrentTraceStep: (currentTraceStep) => set({ currentTraceStep }),
  setIsPlayingTrace: (isPlayingTrace) => set({ isPlayingTrace }),
  setPlaybackSpeedMs: (playbackSpeedMs) => set({ playbackSpeedMs }),
  setExplanation: (explanation) => set({ explanation }),
  setComplexity: (complexity) => set({ complexity }),
  setOptimization: (optimization) => set({ optimization }),
  setDebugReport: (debugReport) => set({ debugReport }),
  setAgentRun: (agentRun) => set({ agentRun }),
  setConversationId: (conversationId) => set({ conversationId }),
}));
