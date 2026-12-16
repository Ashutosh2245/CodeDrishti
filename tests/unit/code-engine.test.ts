import { describe, expect, it } from 'vitest';
import {
  analyzeCodeQuality,
  analyzeDeterministicComplexity,
  parseAndAnalyzeAST,
} from '@codedrishti/code-engine';

describe('Tree-sitter AST & Static Complexity Engine', () => {
  it('parses Python recursive memoized function and detects functions/loops', async () => {
    const code = `
def fib(n, memo={}):
    if n <= 1:
        return n
    if n in memo:
        return memo[n]
    memo[n] = fib(n - 1, memo) + fib(n - 2, memo)
    return memo[n]

for i in range(5):
    print(fib(i))
`;
    const ast = await parseAndAnalyzeAST(code, 'python');
    expect(ast.parseSuccess).toBe(true);
    expect(ast.functions.some((f) => f.name === 'fib' && f.isRecursive)).toBe(true);
    expect(ast.hasRecursion).toBe(true);
    expect(ast.maxLoopDepth).toBe(1);

    const comp = analyzeDeterministicComplexity(code, ast);
    expect(comp.signals.recursiveFunctions).toContain('fib');
    expect(comp.timeWorst).toBe('O(n)');
  });

  it('parses Java TwoSum and detects nested loops or HashMap', async () => {
    const code = `
import java.util.*;
public class Main {
    public static int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int c = target - nums[i];
            if (seen.containsKey(c)) return new int[]{seen.get(c), i};
            seen.put(nums[i], i);
        }
        return new int[]{-1, -1};
    }
}
`;
    const ast = await parseAndAnalyzeAST(code, 'java');
    expect(ast.parseSuccess).toBe(true);
    expect(ast.functions.some((f) => f.name === 'twoSum')).toBe(true);
    expect(ast.maxLoopDepth).toBe(1);

    const quality = analyzeCodeQuality(code, ast);
    expect(quality.overall).toBeGreaterThan(60);
    expect(quality.limitationsNote).toContain('deterministically');
  });

  it('parses C++ binary search and detects logarithmic indicator', async () => {
    const code = `
int bs(int arr[], int n, int target) {
    int left = 0, right = n - 1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (arr[mid] == target) return mid;
        else if (arr[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    return -1;
}
`;
    const ast = await parseAndAnalyzeAST(code, 'cpp');
    expect(ast.parseSuccess).toBe(true);
    expect(ast.maxLoopDepth).toBe(1);
    const comp = analyzeDeterministicComplexity(code, ast);
    expect(comp.timeWorst).toBe('O(log n)');
    expect(comp.signals.logarithmicIndicators.length).toBeGreaterThan(0);
  });

  it('handles malformed JavaScript gracefully and maps syntax errors with line numbers', async () => {
    const brokenJs = `function bad( {\n  return 1 + ;\n}`;
    const ast = await parseAndAnalyzeAST(brokenJs, 'javascript');
    expect(ast.parseSuccess).toBe(false);
    expect(ast.syntaxErrors.length).toBeGreaterThan(0);
    expect(ast.syntaxErrors[0].line).toBeGreaterThanOrEqual(1);

    const comp = analyzeDeterministicComplexity(brokenJs, ast);
    expect(comp.confidence).toBe('LOW');
    expect(comp.uncertaintyWarning).toBeTruthy();
  });
});
