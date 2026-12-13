// src/plugins/linter/linter.section-index.module.ts

import type { ModuleDef } from '../cli/types.ts';
import { resolveModuleUi } from '../utils/module-ui.js';

type Issue = {
  filePath: string;
  line: number;
  character: number;
  severity: string;
  message: string;
};

type LintResult = {
  success: boolean;
  reason?: string;
  totalIssues: number;
  totalFixed: number;
  issues: Issue[];
  allMdFiles: string[];
};

type LintOpts = { fix?: boolean; types?: string[] };
type LintFn = (rootDir: string, opts?: LintOpts) => LintResult;

async function loadFn(): Promise<LintFn> {
  const mod = await import('./linter.section-index.js');
  const m = mod as unknown as {
    lintSectionIndex: LintFn;
    default?: { lintSectionIndex: LintFn };
  };
  return m.lintSectionIndex ?? m.default!.lintSectionIndex;
}

export const linterSectionIndexModule: ModuleDef = {
  name: 'linter.section-index',
  description: 'Проверить соответствие sectionIndex числовому префиксу title (UX / CLI)',
  phase: 'pre',
  defaultOrder: 940,
  args: [
    {
      name: 'fix',
      flag: '--fix',
      type: 'boolean',
      description: 'Автоматически исправить sectionIndex по числовому префиксу title',
      default: false,
    },
    {
      name: 'types',
      flag: '--types',
      type: 'string',
      description: 'Типы секций через запятую (Page, Chapter, Section, Part). По умолчанию: Page',
      default: 'Page',
    },
  ],
  async load() {
    const lintSectionIndex = await loadFn();
    return {
      async run(opts) {
        const options = opts || {};
        const ui = resolveModuleUi(options);
        const rootDir = options.rootDir;

        if (!rootDir || typeof rootDir !== 'string') {
          throw new Error('linter.section-index: rootDir is required');
        }

        const fix = options.fix === true;

        let types: string[] | undefined;
        const raw = options.types;
        if (Array.isArray(raw)) {
          types = raw as string[];
        } else if (typeof raw === 'string' && raw.trim().length > 0) {
          types = raw.split(',').map(s => s.trim()).filter(Boolean);
        }

        const result = lintSectionIndex(rootDir, { fix, types });

        if (!result.success) {
          throw new Error(`linter.section-index: ${result.reason || 'unknown error'}`);
        }

        if (fix) {
          if (result.totalFixed > 0) {
            ui.info(`✅ Исправлено файлов: ${result.totalFixed}.`);
          }
          if (result.totalIssues > 0) {
            ui.error(`❌ Не удалось исправить: ${result.totalIssues}.`);
            for (const issue of result.issues) {
              ui.error(`   ${issue.filePath}:${issue.line + 1} ${issue.message}`);
            }
          } else if (result.totalFixed === 0) {
            ui.info('✅ Все sectionIndex уже валидны — исправлять нечего.');
          }
        } else {
          if (result.totalIssues === 0) {
            ui.info('✅ Все sectionIndex валидны.');
          } else {
            ui.warn(
              `⚠️ Найдено проблем с sectionIndex: ${result.totalIssues}. ` +
              `Подробности — в консоли и панели «Проблемы».`,
            );
          }
        }
      },
    };
  },
};