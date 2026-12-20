// src/plugins/content/append.module.ts
import type { ModuleDef } from '../cli/types.ts';

type RunFn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRun(): Promise<RunFn> {
    const mod = await import('./content.append.js');
    const m = mod as unknown as { run: RunFn; default?: { run: RunFn } };
    return m.run ?? m.default!.run;
}

export const contentAppendModule: ModuleDef = {
    name: 'content-append',
    description:
        'Добавляет выбранный файл/папку в toc.yaml Diplodoc-проекта. ' +
        'При отсутствии toc.yaml — создаёт его (рекурсивно для подпапок).',
    phase: 'pre',
    defaultOrder: 0,
    args: [],
    async load() {
        const runImpl = await loadRun();
        return {
            async run(opts: Record<string, unknown>): Promise<void> {
                await runImpl(opts);
            },
        };
    },
};