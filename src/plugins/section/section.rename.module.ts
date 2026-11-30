// src/plugins/section/section.rename.module.ts

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./section.rename.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const sectionRenameModule: ModuleDef = {
    name: 'section.rename',
    description: 'Переименовать раздел документации (UX / CLI)',
    phase: 'pre',
    defaultOrder: 901,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};