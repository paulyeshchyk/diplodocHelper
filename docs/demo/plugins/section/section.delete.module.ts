// src/plugins/section/section.delete.module.ts

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./section.delete.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const sectionDeleteModule: ModuleDef = {
    name: 'section.delete',
    description: 'Удалить раздел документации (UX / CLI)',
    phase: 'pre',
    defaultOrder: 903,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};