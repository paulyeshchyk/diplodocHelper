// @ts-nocheck

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./install.scripts.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const installScriptsModule: ModuleDef = {
    name: 'installScripts',
    description: 'Скопировать скрипты расширения в целевую па проекта',
    phase: 'pre',
    defaultOrder: 999,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};