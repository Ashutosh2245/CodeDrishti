import type { SupportedLanguage } from '@codemind/shared';
import type { SupportedLang } from '@codemind/database';

export function toPrismaLang(lang: SupportedLanguage): SupportedLang {
  switch (lang) {
    case 'java':
      return 'JAVA';
    case 'python':
      return 'PYTHON';
    case 'cpp':
      return 'CPP';
    case 'javascript':
      return 'JAVASCRIPT';
  }
}

export function fromPrismaLang(lang: SupportedLang): SupportedLanguage {
  switch (lang) {
    case 'JAVA':
      return 'java';
    case 'PYTHON':
      return 'python';
    case 'CPP':
      return 'cpp';
    case 'JAVASCRIPT':
      return 'javascript';
  }
}
