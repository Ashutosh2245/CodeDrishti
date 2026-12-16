import type { ASTSummary, CodeQualityScore } from '@codedrishti/shared';

export function analyzeCodeQuality(code: string, ast: ASTSummary): CodeQualityScore {
  const lines = code.split(/\r?\n/);
  const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
  const avgLineLength =
    nonEmptyLines.length > 0
      ? nonEmptyLines.reduce((acc, l) => acc + l.length, 0) / nonEmptyLines.length
      : 0;

  // Readability: line length, comments, whitespace balance
  const commentLines = nonEmptyLines.filter((l) => /^\s*(\/\/|#|\/\*|\*)/.test(l)).length;
  const longLines = nonEmptyLines.filter((l) => l.length > 100).length;
  let readability = 88 - longLines * 5;
  if (avgLineLength > 80) readability -= 10;
  if (nonEmptyLines.length > 25 && commentLines === 0) readability -= 8;
  readability = Math.max(25, Math.min(100, Math.round(readability)));

  // Naming quality: single-letter non-loop vars vs descriptive names
  const nonLoopSingleCharVars = ast.variables.filter(
    (v) => v.name.length === 1 && !['i', 'j', 'k', 'n', 'm', 'x', 'y'].includes(v.name)
  ).length;
  const namingQuality = Math.max(30, Math.min(100, 92 - nonLoopSingleCharVars * 8));

  // Structure & modularity
  const fnCount = ast.functions.length;
  const maxFnLength = ast.functions.reduce(
    (max, f) => Math.max(max, f.range.end.row - f.range.start.row + 1),
    0
  );
  let structure = 86;
  if (nonEmptyLines.length > 30 && fnCount <= 1) structure -= 15;
  if (maxFnLength > 50) structure -= 12;
  if (!ast.parseSuccess) structure -= 25;
  structure = Math.max(20, Math.min(100, structure));

  // Complexity score based on nesting depth & branch count
  const complexityScore = Math.max(
    20,
    Math.min(100, 96 - ast.maxLoopDepth * 14 - Math.max(0, ast.conditionals.length - 4) * 3)
  );

  // Simple exact-line duplication detection (normalized whitespace)
  const lineFreq = new Map<string, number>();
  for (const line of nonEmptyLines) {
    const trimmed = line.trim();
    if (trimmed.length < 18 || trimmed === '{' || trimmed === '}') continue;
    lineFreq.set(trimmed, (lineFreq.get(trimmed) ?? 0) + 1);
  }
  const duplicationNotes: string[] = [];
  for (const [snippet, count] of lineFreq.entries()) {
    if (count >= 3) {
      duplicationNotes.push(`Repeated statement (${count}x): "${snippet.slice(0, 60)}"`);
    }
  }

  const maintainability = Math.max(
    20,
    Math.min(100, Math.round((structure + readability + complexityScore) / 3 - duplicationNotes.length * 6))
  );

  const overall = Math.round(
    readability * 0.22 +
      maintainability * 0.24 +
      complexityScore * 0.2 +
      structure * 0.18 +
      namingQuality * 0.16
  );

  return {
    overall,
    readability,
    maintainability,
    complexityScore,
    structure,
    namingQuality,
    duplicationNotes,
    limitationsNote:
      'Scores are derived deterministically from AST structure, nesting depth, function modularity, naming heuristics, and statement repetition. They do not measure domain correctness or algorithmic optimality.',
  };
}
