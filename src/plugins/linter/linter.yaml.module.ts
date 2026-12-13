// src/plugins/linter/linter.yaml.module.ts

import type { ModuleDef } from '../cli/types.ts';
import { resolveModuleUi } from '../utils/module-ui.js';

type Issue = { filePath: string; severity: string; reason: string; details?: string };
type Result = {
    success: boolean;
    totalFiles: number;
    issues: Issue[];
    modifiedFiles: string[];
};

type ValidateFn = (
    rootDir: string,
    opts?: { fix?: boolean; extensions?: string[] },
) => Result;
type ErrCtor = new (r: Result) => Error;

type Loaded = { validateYamlFiles: ValidateFn; YamlValidationError: ErrCtor };

async function loadFn(): Promise<Loaded> {
    const mod = await import('./linter.yaml.js');
    const m = mod as unknown as Partial<Loaded> & { default?: Partial<Loaded> };

    const chosen = typeof m.validateYamlFiles === 'function' ? m : m.default;

    if (
        typeof chosen?.validateYamlFiles !== 'function' ||
        typeof chosen.YamlValidationError !== 'function'
    ) {
        throw new Error('Invalid linter.yaml module exports');
    }

    return {
        validateYamlFiles: chosen.validateYamlFiles,
        YamlValidationError: chosen.YamlValidationError,
    };
}

export const linterYamlModule: ModuleDef = {
    name: 'linter.yaml',
    description: 'Проверить YAML (line endings + парсинг)',
    phase: 'pre',
    defaultOrder: 950,
    args: [
        {
            name: 'fix',
            flag: '--fix',
            type: 'boolean',
            description: 'Нормализовать line endings (lone CR → CRLF/LF)',
            default: false,
        },
        {
            name: 'extensions',
            flag: '--extensions',
            type: 'string',
            description: 'Расширения через запятую',
            default: '.yaml,.yml',
        },
    ],
    async load() {
        const { validateYamlFiles, YamlValidationError } = await loadFn();
        return {
            async run(opts) {
                const options = opts || {};
                const ui = resolveModuleUi(options);
                const rootDir = options.rootDir;

                if (!rootDir || typeof rootDir !== 'string') {
                    throw new Error('linter.yaml: rootDir is required');
                }

                const fix = options.fix === true;
                const raw = options.extensions;
                const extensions =
                    typeof raw === 'string' && raw.trim()
                        ? raw.split(',').map((s: string) => s.trim()).filter(Boolean)
                        : undefined;

                const result = validateYamlFiles(rootDir, { fix, extensions });

                if (fix && result.modifiedFiles.length > 0) {
                    ui.info(`✅ Нормализовано файлов: ${result.modifiedFiles.length}.`);
                }

                if (!result.success) {
                    // По требованию: собираем ВСЁ в исключение со списком
                    throw new YamlValidationError(result);
                }

                ui.info(`✅ Все YAML-файлы валидны (проверено ${result.totalFiles}).`);
            },
        };
    },
};