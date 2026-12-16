import type {
  ASTSummary,
  ComplexityReport,
  DebugReport,
  ExplanationReport,
  OptimizationReport,
} from '@codedrishti/shared';

export interface ValidationAuditResult {
  warnings: string[];
  explanation?: ExplanationReport;
  complexity?: ComplexityReport;
  optimization?: OptimizationReport;
  debug?: DebugReport;
}

export function runValidationAgent(params: {
  ast: ASTSummary;
  explanation?: ExplanationReport;
  complexity?: ComplexityReport;
  optimization?: OptimizationReport;
  debug?: DebugReport;
}): ValidationAuditResult {
  const warnings: string[] = [];
  const maxLine = Math.max(1, params.ast.lineCount);

  let explanation = params.explanation;
  if (explanation) {
    const outOfBounds = explanation.lineByLine.filter((l) => l.line < 1 || l.line > maxLine);
    if (outOfBounds.length > 0) {
      warnings.push(
        `Filtered ${outOfBounds.length} explanation item(s) referencing out-of-range line numbers.`
      );
      explanation = {
        ...explanation,
        lineByLine: explanation.lineByLine.filter((l) => l.line >= 1 && l.line <= maxLine),
      };
    }
  }

  let debug = params.debug;
  if (debug) {
    debug = {
      ...debug,
      issues: debug.issues.map((issue) => ({
        ...issue,
        line: issue.line > maxLine ? maxLine : issue.line,
      })),
    };
  }

  const optimization = params.optimization;
  if (optimization && optimization.validationStatus !== 'VERIFIED') {
    warnings.push(`Optimization validation status is ${optimization.validationStatus}.`);
  }

  const complexity = params.complexity;
  if (complexity && complexity.confidence !== 'HIGH' && !complexity.uncertaintyWarning) {
    warnings.push('Complexity analysis confidence is below HIGH; interpret bounds as heuristic.');
  }

  return {
    warnings,
    explanation,
    complexity,
    optimization,
    debug,
  };
}
