import { resolveLangDir } from '../cli/module-helpers.ts';
import type { ModuleDef } from '../cli/types.ts';

type Warning = { type: string; message: string; sectionPath: string };
type ReindexSortFn = (
    {
        sortOrder?: string,
        sortKind?: string,
        pageCascade?: string,
        fixBrokenIndices: boolean,
        compact?: boolean,
    }
)
type ReindexFn = (
    rootDir: string,
    sortFn: ReindexSortFn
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
    args: [
        {
            name: 'sortOrder',
            flag: '--sort-order',
            type: 'string',
            description: 'Порядок сортировки toc: ascending | descending | none',
            default: 'ascending',
        },
        {
            name: 'sortKind',
            flag: '--sort-kind',
            type: 'string',
            description: 'Куда девать неиндексируемые: nonIndexedTop | nonIndexedBottom',
            default: 'nonIndexedBottom',
        },
        {
            name: 'pageCascade',
            flag: '--page-cascade',
            type: 'string',
            description: 'Каскад в Page: own | inherit | skip',
            default: 'own',
        },
        {
            name: 'fixBrokenIndices',
            flag: '--fix-broken-indices',
            type: 'boolean',
            description: 'Чинить потомков с неверным префиксом (иначе только warning)',
            default: false,
        },
        {
            name: 'compact',
            flag: '--compact',
            type: 'boolean',
            description: 'Сжать нумерацию: устранить гэпы, пронумеровать строго последовательно',
            default: false,
        },
    ],
    async load() {
        const reindexDirectory = await loadFn();
        return {
            async run(opts) {
                const lang = String(opts.lang ?? 'ru');
                const rootDir =
                    typeof opts.rootDir === 'string' && opts.rootDir.trim()
                        ? require('node:path').resolve(opts.rootDir)
                        : resolveLangDir(opts, lang);
                console.error("reindexing");
                const warnings = reindexDirectory(rootDir, {
                    sortOrder: opts.sortOrder as string | undefined,
                    sortKind: opts.sortKind as string | undefined,
                    pageCascade: opts.pageCascade as string | undefined,
                    fixBrokenIndices: opts.fixBrokenIndices === true,
                    compact: opts.compact === true,
                });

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