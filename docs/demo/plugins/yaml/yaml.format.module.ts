// src/plugins/yaml/yaml.format.module.ts

// @ts-nocheck

import type { ModuleDef } from '../cli/types.ts';

type Fn = (opts: Record<string, unknown>) => Promise<unknown>;

async function loadFn(): Promise<Fn> {
    const mod = await import('./yaml.format.js');
    const m = mod as unknown as { run: Fn; default?: { run: Fn } };
    return m.run ?? m.default!.run;
}

export const yamlFormatModule: ModuleDef = {
    name: 'yaml.format',
    description: 'Переключить форматирование (bold/italic/mono) в YAML-значении',
    phase: 'pre',
    defaultOrder: 990,
    args: [],
    async load() {
        const run = await loadFn();
        return { run };
    },
};