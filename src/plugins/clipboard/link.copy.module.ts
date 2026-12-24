// src/plugins/clipboard/link.copy.module.ts

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<void>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./link.copy.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const linkCopyModule: ModuleDef = {
    name: 'link.copy',
    description: 'Скопировать ссылку на файл/раздел в буфер обмена (UX / CLI)',
    phase: 'pre',
    defaultOrder: 940,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};