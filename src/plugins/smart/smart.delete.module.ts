// @ts-nocheck
import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./smart.delete.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const smartDeleteModule: ModuleDef = {
    name: 'smart.delete',
    description: 'Умное удаление (раздел или файл) с обновлением ссылок',
    phase: 'pre',
    defaultOrder: 981,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};