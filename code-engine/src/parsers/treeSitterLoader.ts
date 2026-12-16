import path from 'node:path';
import { createRequire } from 'node:module';
import type { SupportedLanguage } from '@codedrishti/shared';
import Parser from 'web-tree-sitter';

const require = createRequire(import.meta.url);

const WASM_FILE_MAP: Record<SupportedLanguage, string> = {
  java: 'tree-sitter-java.wasm',
  python: 'tree-sitter-python.wasm',
  cpp: 'tree-sitter-cpp.wasm',
  javascript: 'tree-sitter-javascript.wasm',
};

let initialized = false;
let initPromise: Promise<void> | null = null;
const languageCache = new Map<SupportedLanguage, Parser.Language>();

export async function ensureTreeSitterInit(): Promise<void> {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      const wasmDir = path.dirname(require.resolve('web-tree-sitter/tree-sitter.wasm'));
      await Parser.init({
        locateFile(scriptName: string) {
          return path.join(wasmDir, scriptName);
        },
      });
      initialized = true;
    })();
  }
  await initPromise;
}

export async function getLanguageParser(language: SupportedLanguage): Promise<Parser> {
  await ensureTreeSitterInit();

  let lang = languageCache.get(language);
  if (!lang) {
    const wasmsPkgDir = path.dirname(require.resolve('tree-sitter-wasms/package.json'));
    const wasmPath = path.join(wasmsPkgDir, 'out', WASM_FILE_MAP[language]);
    lang = await Parser.Language.load(wasmPath);
    languageCache.set(language, lang);
  }

  const parser = new Parser();
  parser.setLanguage(lang);
  return parser;
}
