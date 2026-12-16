import type Parser from 'web-tree-sitter';
import type {
  ASTConditionalInfo,
  ASTDiagnostic,
  ASTFunctionInfo,
  ASTLoopInfo,
  ASTNormalizedNode,
  ASTSummary,
  ASTVariableInfo,
  SourceRange,
  SupportedLanguage,
} from '@codedrishti/shared';
import { getLanguageParser } from '../parsers/treeSitterLoader.js';

type SyntaxNode = Parser.SyntaxNode;

const FUNCTION_NODE_TYPES = new Set([
  'function_declaration',
  'function_definition',
  'method_declaration',
  'constructor_declaration',
  'arrow_function',
  'function_expression',
  'lambda_expression',
]);

const LOOP_NODE_TYPE_MAP: Record<string, ASTLoopInfo['type']> = {
  for_statement: 'for',
  for_in_statement: 'enhanced_for',
  for_of_statement: 'enhanced_for',
  enhanced_for_statement: 'enhanced_for',
  for_range_loop: 'enhanced_for',
  while_statement: 'while',
  do_statement: 'do_while',
  list_comprehension: 'comprehension',
  set_comprehension: 'comprehension',
  dictionary_comprehension: 'comprehension',
};

const CONDITIONAL_NODE_MAP: Record<string, ASTConditionalInfo['type']> = {
  if_statement: 'if',
  elif_clause: 'else_if',
  else_clause: 'else',
  switch_statement: 'switch',
  switch_expression: 'switch',
  conditional_expression: 'ternary',
  ternary_expression: 'ternary',
};

const CALL_NODE_TYPES = new Set([
  'call_expression',
  'call',
  'method_invocation',
  'object_creation_expression',
]);

const RETURN_NODE_TYPES = new Set(['return_statement']);

function toRange(node: SyntaxNode): SourceRange {
  return {
    start: { row: node.startPosition.row + 1, column: node.startPosition.column },
    end: { row: node.endPosition.row + 1, column: node.endPosition.column },
  };
}

function getLineSnippet(lines: string[], rowIndexZeroBased: number): string {
  return (lines[rowIndexZeroBased] ?? '').trim().slice(0, 120);
}

function extractIdentifierName(node: SyntaxNode | null): string | undefined {
  if (!node) return undefined;
  if (
    node.type === 'identifier' ||
    node.type === 'field_identifier' ||
    node.type === 'property_identifier' ||
    node.type === 'type_identifier'
  ) {
    return node.text;
  }
  const child = node.namedChildren.find(
    (c) =>
      c.type === 'identifier' ||
      c.type === 'field_identifier' ||
      c.type === 'property_identifier'
  );
  if (child) return child.text;
  return node.text.split(/[(\s.<]/)[0] || undefined;
}

function extractFunctionName(node: SyntaxNode): string {
  const declarator = node.childForFieldName('declarator');
  if (declarator) {
    const innerName =
      declarator.childForFieldName('declarator') ??
      declarator.childForFieldName('name') ??
      declarator;
    const extracted = extractIdentifierName(innerName);
    if (extracted) return extracted;
  }
  const nameNode = node.childForFieldName('name');
  if (nameNode) return nameNode.text;

  // Arrow function assigned to variable declarator: const foo = () => ...
  if (node.parent?.type === 'variable_declarator') {
    const varName = node.parent.childForFieldName('name');
    if (varName) return varName.text;
  }

  return '<anonymous>';
}

function extractParameters(node: SyntaxNode): string[] {
  const paramsNode =
    node.childForFieldName('parameters') ??
    node.childForFieldName('declarator')?.childForFieldName('parameters');
  if (!paramsNode) return [];
  const params: string[] = [];
  for (const child of paramsNode.namedChildren) {
    if (child.type === 'comment') continue;
    const text = child.text.trim();
    if (text && text !== 'self' && text !== 'cls') {
      params.push(text.slice(0, 80));
    } else if (text) {
      params.push(text);
    }
  }
  return params;
}

function extractCallName(node: SyntaxNode): string {
  if (node.type === 'method_invocation') {
    const name = node.childForFieldName('name');
    const obj = node.childForFieldName('object');
    return obj ? `${obj.text}.${name?.text ?? ''}` : name?.text ?? node.text.slice(0, 40);
  }
  const fnNode = node.childForFieldName('function') ?? node.childForFieldName('type');
  if (fnNode) return fnNode.text.slice(0, 60);
  return node.text.split('(')[0]?.trim().slice(0, 60) || '<call>';
}

function buildNormalizedTree(node: SyntaxNode, depth = 0, counter = { count: 0 }): ASTNormalizedNode {
  counter.count += 1;
  const maxDepth = 6;
  const maxNodes = 250;
  const children: ASTNormalizedNode[] = [];
  if (depth < maxDepth && counter.count < maxNodes) {
    for (const child of node.namedChildren) {
      if (counter.count >= maxNodes) break;
      children.push(buildNormalizedTree(child, depth + 1, counter));
    }
  }
  return {
    type: node.type,
    text: children.length === 0 ? node.text.slice(0, 80) : undefined,
    range: toRange(node),
    ...(children.length > 0 ? { children } : {}),
  };
}

export function detectLanguageHeuristic(code: string): SupportedLanguage {
  if (/public\s+class\s+\w+|System\.out\.print|import\s+java\./.test(code)) return 'java';
  if (/#include\s*<|std::|using\s+namespace\s+std|int\s+main\s*\(/.test(code)) return 'cpp';
  if (/^\s*def\s+\w+\s*\(|^\s*import\s+\w+|elif\s+.*:|if\s+__name__\s*==/m.test(code)) return 'python';
  return 'javascript';
}

export async function parseAndAnalyzeAST(
  code: string,
  language: SupportedLanguage
): Promise<ASTSummary> {
  const parser = await getLanguageParser(language);
  const tree = parser.parse(code);
  const lines = code.split(/\r?\n/);

  const syntaxErrors: ASTDiagnostic[] = [];
  const functions: ASTFunctionInfo[] = [];
  const loops: ASTLoopInfo[] = [];
  const conditionals: ASTConditionalInfo[] = [];
  const variables: ASTVariableInfo[] = [];
  const calls: Array<{ name: string; line: number }> = [];
  const returns: Array<{ line: number; expression: string }> = [];

  const functionStack: Array<{ info: ASTFunctionInfo; calls: Set<string> }> = [];

  function walk(node: SyntaxNode, loopDepth: number): void {
    const line = node.startPosition.row + 1;

    if (node.type === 'ERROR' || node.isMissing) {
      syntaxErrors.push({
        line,
        column: node.startPosition.column,
        message: node.isMissing
          ? `Missing expected syntax near '${node.type}'`
          : `Syntax error near '${node.text.slice(0, 40) || 'token'}'`,
        severity: 'error',
        snippet: getLineSnippet(lines, node.startPosition.row),
      });
    }

    let enteredFunction = false;
    if (FUNCTION_NODE_TYPES.has(node.type)) {
      const fnName = extractFunctionName(node);
      const returnTypeNode = node.childForFieldName('type') ?? node.childForFieldName('return_type');
      const fnInfo: ASTFunctionInfo = {
        name: fnName,
        parameters: extractParameters(node),
        returnType: returnTypeNode?.text,
        range: toRange(node),
        calls: [],
        isRecursive: false,
      };
      functions.push(fnInfo);
      functionStack.push({ info: fnInfo, calls: new Set() });
      enteredFunction = true;
    }

    let nextLoopDepth = loopDepth;
    const loopKind = LOOP_NODE_TYPE_MAP[node.type];
    if (loopKind) {
      nextLoopDepth = loopDepth + 1;
      const condNode = node.childForFieldName('condition');
      loops.push({
        type: loopKind,
        depth: nextLoopDepth,
        range: toRange(node),
        condition: condNode?.text.slice(0, 100),
      });
    }

    const condKind = CONDITIONAL_NODE_MAP[node.type];
    if (condKind) {
      const condNode = node.childForFieldName('condition');
      conditionals.push({
        type: condKind,
        range: toRange(node),
        condition: condNode?.text.slice(0, 100),
      });
    }

    if (CALL_NODE_TYPES.has(node.type)) {
      const callName = extractCallName(node);
      calls.push({ name: callName, line });
      const activeFn = functionStack[functionStack.length - 1];
      if (activeFn) {
        activeFn.calls.add(callName);
        const simpleCall = callName.split('.').pop();
        if (simpleCall === activeFn.info.name && activeFn.info.name !== '<anonymous>') {
          activeFn.info.isRecursive = true;
        }
      }
    }

    if (RETURN_NODE_TYPES.has(node.type)) {
      returns.push({
        line,
        expression: node.text.replace(/^return\s*/, '').replace(/;$/, '').trim().slice(0, 100),
      });
    }

    // Variable declarations & assignments
    if (node.type === 'variable_declarator') {
      const nameNode = node.childForFieldName('name') ?? node.childForFieldName('declarator');
      const varName = extractIdentifierName(nameNode);
      if (varName) {
        variables.push({ name: varName, kind: 'declaration', line });
      }
    } else if (node.type === 'assignment' || node.type === 'assignment_expression') {
      const leftNode = node.childForFieldName('left');
      const varName = extractIdentifierName(leftNode);
      if (varName) {
        variables.push({ name: varName, kind: 'assignment', line });
      }
    } else if (node.type === 'init_declarator') {
      const decl = node.childForFieldName('declarator');
      const varName = extractIdentifierName(decl);
      if (varName) {
        variables.push({ name: varName, kind: 'declaration', line });
      }
    }

    for (const child of node.children) {
      walk(child, nextLoopDepth);
    }

    if (enteredFunction) {
      const popped = functionStack.pop();
      if (popped) {
        popped.info.calls = Array.from(popped.calls);
      }
    }
  }

  walk(tree.rootNode, 0);

  const maxLoopDepth = loops.reduce((max, l) => Math.max(max, l.depth), 0);
  const hasRecursion = functions.some((f) => f.isRecursive);

  const result: ASTSummary = {
    language,
    detectedLanguage: detectLanguageHeuristic(code),
    lineCount: lines.length,
    parseSuccess: syntaxErrors.length === 0,
    syntaxErrors,
    functions,
    loops,
    conditionals,
    variables,
    calls,
    returns,
    maxLoopDepth,
    hasRecursion,
    normalizedTree: buildNormalizedTree(tree.rootNode),
  };

  tree.delete();
  parser.delete();

  return result;
}
