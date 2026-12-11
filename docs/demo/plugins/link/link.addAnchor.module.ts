import type { ModuleDef } from '../cli/types.ts';

type RunImpl = (opts: Record<string, unknown>) => string;

async function loadRunImpl(): Promise<RunImpl> {
    const mod = await import('./link.addAnchor.js');
    const m = mod as unknown as { run: RunImpl; default?: { run: RunImpl } };
    return m.run ?? m.default!.run;
}

export const linkAddAnchorModule: ModuleDef = {
    name: 'link.addAnchor',
    description: 'Обернуть выделенный текст в якорь (UX / CLI)',
    phase: 'pre',
    defaultOrder: 943,
    args: [],
    async load() {
        const runImpl = await loadRunImpl();
        return {
            async run(opts: Record<string, unknown>): Promise<void> {
                // Для CLI просто выведем результат, для VS Code вернём через callback или обработаем в wrapper
                const result = runImpl(opts);
                if (opts.uiMode === 'console') {
                    console.log(result);
                }
            },
        };
    },
};