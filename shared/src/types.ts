export type SupportedLanguage = 'java' | 'python' | 'cpp' | 'javascript';

export type ExplanationLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export type LanguageMode = 'ENGLISH' | 'HINGLISH';

export type AgentTask =
  | 'understand'
  | 'explain'
  | 'dryRun'
  | 'complexity'
  | 'optimize'
  | 'debug';

export interface SourcePosition {
  row: number; // 1-based line number
  column: number; // 0-based column
}

export interface SourceRange {
  start: SourcePosition;
  end: SourcePosition;
}

export interface ASTFunctionInfo {
  name: string;
  parameters: string[];
  returnType?: string;
  range: SourceRange;
  calls: string[];
  isRecursive: boolean;
}

export interface ASTLoopInfo {
  type: 'for' | 'while' | 'do_while' | 'enhanced_for' | 'comprehension';
  depth: number;
  range: SourceRange;
  condition?: string;
}

export interface ASTVariableInfo {
  name: string;
  kind: 'declaration' | 'assignment' | 'parameter';
  typeHint?: string;
  line: number;
}

export interface ASTConditionalInfo {
  type: 'if' | 'else_if' | 'else' | 'switch' | 'ternary';
  range: SourceRange;
  condition?: string;
}

export interface ASTDiagnostic {
  line: number;
  column: number;
  message: string;
  severity: 'error' | 'warning';
  snippet?: string;
}

export interface ASTSummary {
  language: SupportedLanguage;
  detectedLanguage?: SupportedLanguage;
  lineCount: number;
  parseSuccess: boolean;
  syntaxErrors: ASTDiagnostic[];
  functions: ASTFunctionInfo[];
  loops: ASTLoopInfo[];
  conditionals: ASTConditionalInfo[];
  variables: ASTVariableInfo[];
  calls: Array<{ name: string; line: number }>;
  returns: Array<{ line: number; expression: string }>;
  maxLoopDepth: number;
  hasRecursion: boolean;
  normalizedTree: ASTNormalizedNode;
}

export interface ASTNormalizedNode {
  type: string;
  text?: string;
  range: SourceRange;
  children?: ASTNormalizedNode[];
}

export interface ExecutionResult {
  success: boolean;
  status: 'COMPLETED' | 'COMPILE_ERROR' | 'RUNTIME_ERROR' | 'TIMEOUT' | 'MEMORY_LIMIT' | 'INTERNAL_ERROR';
  stdout: string;
  stderr: string;
  compileOutput: string;
  exitCode: number | null;
  durationMs: number;
  memoryKb: number;
  timedOut: boolean;
  truncated: boolean;
  sandboxMode: 'docker' | 'local-restricted';
}

export interface VariableDelta {
  name: string;
  previous?: string;
  current: string;
  type: string;
  changed: boolean;
}

export interface CallStackFrame {
  functionName: string;
  line: number;
  locals: Record<string, string>;
}

export interface TraceStep {
  stepIndex: number;
  line: number;
  event: 'STEP' | 'CALL' | 'RETURN' | 'EXCEPTION' | 'TERMINATE';
  functionName: string;
  callStack: CallStackFrame[];
  variables: Record<string, VariableDelta>;
  stdoutDelta: string;
  exception?: string;
}

export interface RecursionNode {
  id: string;
  parentId: string | null;
  functionName: string;
  args: string;
  returnValue?: string;
  callStep: number;
  returnStep?: number;
  depth: number;
}

export interface ExecutionTrace {
  language: SupportedLanguage;
  steps: TraceStep[];
  totalSteps: number;
  truncated: boolean;
  maxStepsLimit: number;
  recursionTree: RecursionNode[];
  executionResult: ExecutionResult;
  tracerBackend: 'jdi' | 'sys.settrace' | 'node-inspector' | 'gdb-mi' | 'instrumented-fallback';
  limitationNote?: string;
}

export interface LineExplanation {
  line: number;
  code: string;
  explanation: string;
  whyNecessary: string;
  concept?: string;
}

export interface ExplanationReport {
  overview: string;
  level: ExplanationLevel;
  languageMode: LanguageMode;
  lineByLine: LineExplanation[];
  functions: Array<{ name: string; lineStart: number; summary: string; interactions: string }>;
  dataStructuresUsed: string[];
  algorithmPattern: string;
  selectedLineDetail?: {
    line: number;
    explanation: string;
    contextImpact: string;
  };
}

export interface ComplexityReport {
  timeComplexity: {
    best: string;
    average: string;
    worst: string;
  };
  spaceComplexity: {
    auxiliary: string;
    total: string;
    recursionStack: string;
  };
  deterministicSignals: {
    maxLoopDepth: number;
    hasRecursion: boolean;
    recursiveFunctions: string[];
    logarithmicIndicators: string[];
    sortingOrHashingIndicators: string[];
    heuristicsEstimate: string;
  };
  explanation: string;
  assumptions: string[];
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  uncertaintyWarning?: string;
}

export type OptimizationValidationStatus = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'NOT_VERIFIED';

export interface OptimizationTestCaseResult {
  name: string;
  stdin: string;
  originalStdout: string;
  optimizedStdout: string;
  matched: boolean;
  originalTimeMs: number;
  optimizedTimeMs: number;
  error?: string;
}

export interface OptimizationReport {
  originalComplexity: string;
  optimizedComplexity: string;
  originalSpace: string;
  optimizedSpace: string;
  categories: string[];
  optimizedCode: string;
  tradeoffs: string[];
  explanation: string;
  validationStatus: OptimizationValidationStatus;
  validationSummary: string;
  testResults: OptimizationTestCaseResult[];
}

export interface DebugIssue {
  category:
    | 'SYNTAX_ERROR'
    | 'COMPILATION_ERROR'
    | 'RUNTIME_ERROR'
    | 'LOGICAL_CANDIDATE'
    | 'NULL_REFERENCE'
    | 'INDEX_OUT_OF_BOUNDS'
    | 'DIVISION_BY_ZERO'
    | 'INFINITE_LOOP_RISK'
    | 'DSA_MISTAKE';
  confirmed: boolean;
  line: number;
  description: string;
  rootCause: string;
  suggestedFix: string;
}

export interface DebugReport {
  summary: string;
  issues: DebugIssue[];
  correctedCode?: string;
  edgeCasesToTest: string[];
}

export interface CodeQualityScore {
  overall: number;
  readability: number;
  maintainability: number;
  complexityScore: number;
  structure: number;
  namingQuality: number;
  duplicationNotes: string[];
  limitationsNote: string;
}

export interface AgentExecutionMetrics {
  agentName: string;
  status: 'COMPLETED' | 'SKIPPED' | 'FAILED';
  durationMs: number;
  tokensUsed: number;
  retries: number;
  error?: string;
}

export interface MultiAgentAnalysisResult {
  understanding: {
    purpose: string;
    inputsOutputs: string;
    keySteps: string[];
  };
  explanation?: ExplanationReport;
  complexity?: ComplexityReport;
  optimization?: OptimizationReport;
  debug?: DebugReport;
  qualityScore?: CodeQualityScore;
  agentMetrics: AgentExecutionMetrics[];
  totalTokens: number;
  totalDurationMs: number;
  validationWarnings: string[];
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
