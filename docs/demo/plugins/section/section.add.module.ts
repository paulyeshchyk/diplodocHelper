// src/plugins/section/section.add.module.ts

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./section.add.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const sectionAddModule: ModuleDef = {
    name: 'section.add',
    description: 'Создать раздел документации (UX / CLI)',
    phase: 'pre',
    defaultOrder: 900,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};