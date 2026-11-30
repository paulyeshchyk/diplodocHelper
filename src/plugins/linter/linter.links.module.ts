import type { ModuleDef } from '../cli/types.ts';
import { resolveModuleUi } from '../utils/module-ui.js';

type LintResult = {
    success: boolean;
    reason?: string;
    totalErrors: number;
    totalWarnings: number;
    errors: Array<{
        filePath: string;
        line: number;
        character: number;
        linkUrl: string;
        severity: string;
    }>;
    allMdFiles: string[];
};

type LintFn = (rootDir: string) => LintResult;

async function loadFn(): Promise<LintFn> {
    const mod = await import('./linter.links.js');
    const m = mod as unknown as { lintInternalLinks: LintFn; default?: { lintInternalLinks: LintFn } };
    return m.lintInternalLinks ?? m.default!.lintInternalLinks;
}

export const linterLinksModule: ModuleDef = {
    name: 'linter.links',
    description: 'Проверить внутренние ссылки и якоря (UX / CLI)',
    phase: 'pre',
    defaultOrder: 930,
    args: [],
    async load() {
        const lintInternalLinks = await loadFn();
        return {
            async run(opts) {
                const options = opts || {};
                const ui = resolveModuleUi(options);
                const rootDir = options.rootDir;

                if (!rootDir || typeof rootDir !== 'string') {
                    throw new Error('linter.links: rootDir is required');
                }

                const result = lintInternalLinks(rootDir);

                if (!result.success) {
                    throw new Error(`linter.links: ${result.reason || 'unknown error'}`);
                }

                if (result.totalErrors === 0 && result.totalWarnings === 0) {
                    ui.info('✅ Все ссылки и якоря валидны.');
                } else {
                    const msg = `❌ Найдено ошибок: ${result.totalErrors}, предупреждений: ${result.totalWarnings}.`;
                    ui.warn(msg);
                }
            },
        };
    },
};