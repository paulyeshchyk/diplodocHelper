// src/contrib/commands.ts

import type { CommandHandler } from './types.ts';

/**
 * Ленивый loader. `require(...)` внутри thunk'а выполняется при первом
 * вызове handler'а — не при импорте `commands.ts`. Это позволяет
 * импортировать `COMMANDS` в Jest без `vscode` и без `sharp`/`electron`.
 */
export const lazy = (loader: () => CommandHandler): CommandHandler => {
    let cached: CommandHandler | null = null;
    return (...args) => {
        if (!cached) cached = loader();
        return cached(...args);
    };
};

/** То же, но требует `vscode` внутри thunk'а — для inline-команд. */
export const lazyVscode = (
    loader: (vscode: typeof import('vscode')) => CommandHandler,
): CommandHandler => {
    let cached: CommandHandler | null = null;
    return (...args) => {
        if (!cached) {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const vscode = require('vscode') as typeof import('vscode');
            cached = loader(vscode);
        }
        return cached(...args);
    };
};

