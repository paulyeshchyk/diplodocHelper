// src/plugins/section/section.convert.toSection.module.ts

import type { ModuleDef } from '../cli/types.ts';

type RunFn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadRun(): Promise<RunFn> {
    const mod = await import('./section.convert.toSection.js');
    const m = mod as unknown as { run: RunFn; default?: { run: RunFn } };
    return m.run ?? m.default!.run;
}

export const sectionConvertToSectionModule: ModuleDef = {
    name: 'section.convert.toSection',
    description:
        'Конвертирует md-файл (или все md-файлы в папке, рекурсивно) в раздел Diplodoc: ' +
        'папка с index.md, index.yaml, toc.yaml. Обновляет родительский toc.yaml.',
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