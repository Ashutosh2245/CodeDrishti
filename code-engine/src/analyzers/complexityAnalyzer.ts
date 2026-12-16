import type { ASTSummary, ComplexityReport } from '@codedrishti/shared';

export interface DeterministicComplexityAnalysis {
  timeBest: string;
  timeAverage: string;
  timeWorst: string;
  spaceAuxiliary: string;
  spaceRecursionStack: string;
  signals: ComplexityReport['deterministicSignals'];
  assumptions: string[];
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  uncertaintyWarning?: string;
}

const LOG_LOOP_PATTERN = /(\*=\s*2|\/=\s*2|>>=\s*1|<<=\s*1|mid\s*=.*\/\s*2|mid\s*=.*>>\s*1|\bleft\s*=\s*mid|\bright\s*=\s*mid|\blow\s*=\s*mid|\bhigh\s*=\s*mid)/i;
const SORT_CALL_PATTERN = /^(Arrays\.sort|Collections\.sort|std::sort|sort|sorted|.*\.sort)$/;
const HASH_STRUCTURE_PATTERN = /(HashMap|HashSet|unordered_map|unordered_set|dict\(|set\(|new Map|new Set)/;
const MEMO_PATTERN = /\b(memo|dp|cache|lru_cache|@cache)\b/i;

export function analyzeDeterministicComplexity(
  code: string,
  ast: ASTSummary
): DeterministicComplexityAnalysis {
  const logarithmicIndicators: string[] = [];
  const sortingOrHashingIndicators: string[] = [];
  const recursiveFunctions = ast.functions.filter((f) => f.isRecursive).map((f) => f.name);
  const assumptions: string[] = [];

  if (LOG_LOOP_PATTERN.test(code)) {
    logarithmicIndicators.push('Detected halving/doubling step or binary-search midpoint update');
  }

  for (const call of ast.calls) {
    if (SORT_CALL_PATTERN.test(call.name)) {
      sortingOrHashingIndicators.push(`Sorting call '${call.name}' at line ${call.line}`);
    }
  }

  const hashMatch = code.match(HASH_STRUCTURE_PATTERN);
  if (hashMatch) {
    sortingOrHashingIndicators.push(`Hash-based structure '${hashMatch[1]}' (expected O(1) lookup)`);
  }

  let timeBest = 'O(1)';
  let timeAverage = 'O(1)';
  let timeWorst = 'O(1)';
  let spaceAuxiliary = 'O(1)';
  let spaceRecursionStack = 'O(1)';
  let confidence: 'HIGH' | 'MEDIUM' | 'LOW' = 'HIGH';
  let uncertaintyWarning: string | undefined;

  const hasSort = sortingOrHashingIndicators.some((s) => s.startsWith('Sorting call'));
  const hasLog = logarithmicIndicators.length > 0;
  const hasMemo = MEMO_PATTERN.test(code);

  if (!ast.parseSuccess) {
    confidence = 'LOW';
    uncertaintyWarning =
      'Source code contains syntax errors; complexity estimate is preliminary and may be inaccurate.';
  }

  if (ast.hasRecursion) {
    // Count self-calls per recursive function
    const maxSelfCalls = recursiveFunctions.reduce((max, fnName) => {
      const fn = ast.functions.find((f) => f.name === fnName);
      if (!fn) return max;
      const bodyLines = code.split(/\r?\n/).slice(fn.range.start.row - 1, fn.range.end.row).join('\n');
      const regex = new RegExp(`\\b${fnName}\\s*\\(`, 'g');
      const occurrences = Math.max(0, (bodyLines.match(regex)?.length ?? 1) - 1);
      return Math.max(max, occurrences);
    }, 1);

    if (maxSelfCalls >= 2 && !hasMemo && !hasLog) {
      timeBest = 'O(1)';
      timeAverage = 'O(2^n)';
      timeWorst = 'O(2^n)';
      spaceRecursionStack = 'O(n)';
      spaceAuxiliary = 'O(n)';
      confidence = 'MEDIUM';
      assumptions.push('Branching recursion without memoization detected; assuming ~2 branches per level.');
      uncertaintyWarning =
        uncertaintyWarning ??
        'Exact branching factor depends on runtime base-case termination and input structure.';
    } else if (maxSelfCalls >= 2 && hasLog) {
      timeBest = 'O(n log n)';
      timeAverage = 'O(n log n)';
      timeWorst = 'O(n^2)';
      spaceRecursionStack = 'O(log n) average, O(n) worst';
      spaceAuxiliary = 'O(n)';
      confidence = 'MEDIUM';
      assumptions.push('Divide-and-conquer recursion pattern detected.');
    } else if (hasMemo) {
      timeBest = 'O(n)';
      timeAverage = 'O(n)';
      timeWorst = 'O(n)';
      spaceRecursionStack = 'O(n)';
      spaceAuxiliary = 'O(n)';
      confidence = 'MEDIUM';
      assumptions.push('Memoization/DP cache detected alongside recursion.');
      uncertaintyWarning =
        uncertaintyWarning ??
        'Memoized state-space size depends on number of distinct subproblems.';
    } else {
      timeBest = hasLog ? 'O(1)' : 'O(1)';
      timeAverage = hasLog ? 'O(log n)' : 'O(n)';
      timeWorst = hasLog ? 'O(log n)' : 'O(n)';
      spaceRecursionStack = hasLog ? 'O(log n)' : 'O(n)';
      spaceAuxiliary = spaceRecursionStack;
      confidence = 'MEDIUM';
      assumptions.push('Linear or logarithmic single-branch recursion.');
    }
  } else if (ast.maxLoopDepth === 0) {
    if (hasSort) {
      timeBest = 'O(n log n)';
      timeAverage = 'O(n log n)';
      timeWorst = 'O(n log n)';
    }
  } else if (ast.maxLoopDepth === 1) {
    if (hasLog && !hasSort) {
      timeBest = 'O(1)';
      timeAverage = 'O(log n)';
      timeWorst = 'O(log n)';
      assumptions.push('Single loop with halving/doubling step.');
    } else if (hasSort) {
      timeBest = 'O(n log n)';
      timeAverage = 'O(n log n)';
      timeWorst = 'O(n log n)';
      assumptions.push('Dominated by O(n log n) sorting operation.');
    } else {
      timeBest = 'O(1)';
      timeAverage = 'O(n)';
      timeWorst = 'O(n)';
      assumptions.push('Single-level loop over input size n.');
    }
  } else if (ast.maxLoopDepth === 2) {
    timeBest = 'O(n)';
    timeAverage = 'O(n^2)';
    timeWorst = 'O(n^2)';
    confidence = hasLog ? 'LOW' : 'MEDIUM';
    assumptions.push('Nested loops of depth 2; assuming independent bounds proportional to n.');
    if (hasLog) {
      timeAverage = 'O(n log n)';
      timeWorst = 'O(n log n)';
      uncertaintyWarning =
        uncertaintyWarning ??
        'Nested loop includes logarithmic step indicators; verify exact inner/outer bound relationship.';
    } else {
      uncertaintyWarning =
        uncertaintyWarning ??
        'Nested loop complexity assumes both loops scale with input size n (could be O(n*m) or O(n) for amortized two-pointer).';
    }
  } else {
    timeBest = `O(n^${ast.maxLoopDepth})`;
    timeAverage = `O(n^${ast.maxLoopDepth})`;
    timeWorst = `O(n^${ast.maxLoopDepth})`;
    confidence = 'LOW';
    uncertaintyWarning =
      uncertaintyWarning ??
      `Deeply nested loops (depth ${ast.maxLoopDepth}) detected; bounds may depend on independent variables or early exits.`;
  }

  if (/\b(new\s+\w+\[|vector<|ArrayList|HashMap|dict\(|\[\s*\]|\{\s*\})/.test(code) && spaceAuxiliary === 'O(1)') {
    spaceAuxiliary = 'O(n)';
    assumptions.push('Dynamic container or array allocation detected.');
  }

  if (ast.loops.some((l) => l.type === 'while') && confidence === 'HIGH') {
    confidence = 'MEDIUM';
    uncertaintyWarning =
      uncertaintyWarning ??
      'While-loop termination depends on runtime data values; worst-case assumes monotonic progress.';
  }

  return {
    timeBest,
    timeAverage,
    timeWorst,
    spaceAuxiliary,
    spaceRecursionStack,
    signals: {
      maxLoopDepth: ast.maxLoopDepth,
      hasRecursion: ast.hasRecursion,
      recursiveFunctions,
      logarithmicIndicators,
      sortingOrHashingIndicators,
      heuristicsEstimate: `${timeWorst} time, ${spaceAuxiliary} auxiliary space`,
    },
    assumptions,
    confidence,
    uncertaintyWarning,
  };
}
