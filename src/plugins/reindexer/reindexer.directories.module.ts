import { resolveLangDir } from '../cli/module-helpers.ts';
import type { ModuleDef } from '../cli/types.ts';

type Warning = { type: string; message: string; sectionPath: string };
type ReindexFn = (
    rootDir: string,
    parentIndex?: string,
    sortOrder?: string,
    sortKind?: string,
) => Warning[];

async function loadFn(): Promise<ReindexFn> {
    const mod = await import('./reindexer.directories.js');
    const m = mod as unknown as { reindexDirectory: ReindexFn; default?: { reindexDirectory: ReindexFn } };
    return m.reindexDirectory ?? m.default!.reindexDirectory;
}

export const reindexDirectoriesModule: ModuleDef = {
    name: 'reindexDirectories',
    description: 'Переиндексирует разделы документации (номера, имена папок)',
    phase: 'pre',
    defaultOrder: 62,
    args: [],
    async load() {
        const reindexDirectory = await loadFn();
        return {
            async run(opts) {
                const lang = String(opts.lang ?? 'ru');
                const rootDir =
                    typeof opts.rootDir === 'string' && opts.rootDir.trim()
                        ? require('node:path').resolve(opts.rootDir)
                        : resolveLangDir(opts, lang);
                const warnings = reindexDirectory(rootDir);
                if (warnings.length > 0) {
                    const unique = new Set(warnings.map(w => w.message));
                    console.warn(
                        `[reindexDirectories] ${warnings.length} предупреждений: ` +
                        Array.from(unique).join('; '),
                    );
                }
            },
        };
    },
};