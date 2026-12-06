---
title: Extension-To-Extension
sectionType: Page
pureTitle: Extension-To-Extension
sectionIndex: ""
---


Отличная мысль! То, что вы описываете, является классической задачей **межрасширенного взаимодействия (Extension-to-Extension Communication)** в VS Code.

Прямой вызов `vscode.commands.executeCommand('diplodoc-helper.xxx')` работает, но он хрупок:
1. Нет проверки типов аргументов.
2. Если вы переименуете команду в `diplodochelper`, `diplodoc-toc-tree` молча сломается (или выдаст ошибку только в рантайime).
3. Вы не можете использовать преимущества вашей новой архитектуры `ModuleDef` напрямую.

**Рекомендуемый паттерн VS Code:** Экспорт типизированного API-объекта из функции `activate()` расширения-провайдера (`diplodochelper`) и его импорт в расширение-потребитель (`diplodoc-toc-tree`).

Вот пошаговая инструкция, как это сделать элегантно и типобезопасно.

---

### Шаг 1: Определите контракт API в `diplodochelper`

Создайте файл `src/api.ts` (или `src/extension-api.ts`) в расширении `diplodochelper`. Здесь мы опишем, что именно мы разрешаем вызывать извне.

```typescript
// src/api.ts (в расширении diplodochelper)
import * as vscode from 'vscode';

export interface DiplodocHelperAPI {
    /**
     * Создает новый раздел документации.
     * @param uri URI папки, в которой нужно создать раздел (или где находится курсор).
     */
    createSection(uri: vscode.Uri): Promise<void>;

    /**
     * Умное удаление (раздела или файла).
     */
    smartDelete(uri: vscode.Uri): Promise<void>;

    /**
     * Переименование раздела.
     */
    renameSection(uri: vscode.Uri): Promise<void>;

    /**
     * Перемещение раздела.
     */
    moveSection(uri: vscode.Uri): Promise<void>;

    /**
     * Копирование ссылки на файл/раздел в буфер обмена.
     */
    copyLink(uri: vscode.Uri): Promise<void>;
}
```

### Шаг 2: Реализуйте и верните этот API в `activate`

В файле `src/extension.ts` расширения `diplodochelper` мы теперь не просто регистрируем команды, но и возвращаем объект, реализующий этот интерфейс. 

*Бонус:* Поскольку мы уже мигрировали логику в `ModuleDef`, мы можем вызывать её **напрямую**, минуя глобальный реестр команд VS Code! Это делает вызовы мгновенными и изолированными.

```typescript
// src/extension.ts (в расширении diplodochelper)
import * as vscode from 'vscode';
import { DiplodocHelperAPI } from './api';

// Импортируем наши модули (пример для section)
import { sectionAddModule } from './plugins/section/section.add.module';
import { sectionDeleteModule } from './plugins/section/section.delete.module';
// ... импортируйте остальные нужные модули

export function activate(context: vscode.ExtensionContext): DiplodocHelperAPI {
    console.log('Diplodoc Helper is now active!');

    // ... ваша существующая логика регистрации команд для UI ...

    // ВОЗВРАЩАЕМ API для других расширений
    return {
        async createSection(uri: vscode.Uri) {
            const impl = await sectionAddModule.load();
            await impl.run({ uri, uiMode: 'vscode' });
        },

        async smartDelete(uri: vscode.Uri) {
            // Здесь можно загрузить соответствующий модуль, например:
            // const impl = await smartDeleteModule.load();
            // await impl.run({ uri, uiMode: 'vscode' });
            
            // Пока оставим как fallback на команду, если модуль еще не готов
            await vscode.commands.executeCommand('diplodoc-helper.smart.delete', uri);
        },

        async renameSection(uri: vscode.Uri) {
            // Аналогично: загрузка модуля и вызов run()
            await vscode.commands.executeCommand('diplodoc-helper.renameSection', uri);
 in
        },

        async moveSection(uri: vscode.Uri) {
            await vscode.commands.executeCommand('diplodoc-helper.moveSection', uri);
        },

        async copyLink(uri: vscode.Uri) {
            await vscode.commands.executeCommand('diplodoc-helper.copyLink', uri);
        }
    };
}

export function deactivate() {}
```

### Шаг 3: Опишите этот API в расширении `diplodoc-toc-tree`

Поскольку `diplodoc-toc-tree` — это отдельный проект, он не видит файлы `diplodochelper` напрямую. Самый простой способ без настройки сложных monorepo-сборок — просто продублировать этот интерфейс в виде `.d.ts` файла.

Создайте файл `src/diplodoc-helper-api.d.ts` в расширении `diplodoc-toc-tree`:

```typescript
// src/diplodoc-helper-api.d.ts (в расширении diplodoc-toc-tree)
import * as vscode from 'vscode';

export interface DiplodocHelperAPI {
    createSection(uri: vscode.Uri): Promise<void>;
    smartDelete(uri: vscode.Uri): Promise<void>;
    renameSection(uri: vscode.Uri): Promise<void>;
    moveSection(uri: vscode.Uri): Promise<void>;
    copyLink(uri: vscode.Uri): Promise<void>;
}
```

### Шаг 4: Используйте API в `diplodoc-toc-tree`

Теперь мы полностью переписываем вашу функцию `callHelper`. Она становится типобезопасной, а проверка наличия расширения происходит один раз при активации.

```typescript
// src/extension.ts (в расширении diplodoc-toc-tree)
import * as vscode from 'vscode';
import * as fs from 'fs';
import { DiplodocHelperAPI } from './diplodoc-helper-api'; // Импортируем наш интерфейс
import { TocTreeProvider, TreeElement, getFolderPathFromElement } from './tocTreeProvider';
import { findDocsRoot } from './tocModel';

let provider: TocTreeProvider | undefined;
let treeView: vscode.TreeView<TreeElement> | undefined;
let helperApi: DiplodocHelperAPI | undefined; // <-- Храним ссылку на API

async function callHelperAction(
    action: keyof DiplodocHelperAPI, 
    folderPath: string | undefined
): Promise<void> {
    if (!folderPath) {
        vscode.window.showWarningMessage('Не удалось определить папку секции для этой ноды.');
        return;
    }
    if (!fs.existsSync(folderPath)) {
        vscode.window.showWarningMessage(`Папка не найдена: ${folderPath}`);
        return;
    }

    if (!helperApi) {
        vscode.window.showErrorMessage('API Diplodoc Helper недоступно. Проверьте, установлено ли расширение.');
        return;
    }

    const uri = vscode.Uri.file(folderPath);
    try {
        // Вызываем метод напрямую через типизированный API!
        await helperApi[action](uri);
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Ошибка при выполнении действия: ${msg}`);
    }
}

// ... (ваш код updateTreeViewTitle и прочее без изменений) ...

export async function activate(context: vscode.ExtensionContext) {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

    // 1. Инициализация TreeView (ваш код)
    provider = new TocTreeProvider(workspaceRoot);
    vscode.commands.executeCommand('setContext', 'diplodocTocTree.viewMode', 'tree');
    treeView = vscode.window.createTreeView('diplodocTocTree', {
        treeDataProvider: provider,
        showCollapseAll: true,
    });
    context.subscriptions.push(treeView);
    updateTreeViewTitle();

    // 2. ПОЛУЧЕНИЕ API от Diplodoc Helper
    const helperExt = vscode.extensions.getExtension<DiplodocHelperAPI>('paulyestchick.diplodochelper');
    if (!helperExt) {
        vscode.window.showWarningMessage('Расширение "Diplodoc Helper" не найдено. Функции редактирования будут недоступны.');
    } else {
        // activate() вернет наш объект API. Если расширение уже активно, оно вернет его мгновенно.
        helperApi = await helperExt.activate(); 
    }

    // 3. Регистрация команд (используем новый callHelperAction)
    context.subscriptions.push(
        vscode.commands.registerCommand('diplodocTocTree.refresh', () => provider?.refresh())
    );

    const helperWrappers: Array<{ id: string; action: keyof DiplodocHelperAPI }> = [
        { id: 'diplodocTocTree.createSection', action: 'createSection' },
        { id: 'diplodocTocTree.deleteSection', action: 'smartDelete' },
        { id: 'diplodocTocTree.renameSection', action: 'renameSection' },
        { id: 'diplodocTocTree.moveSection', action: 'moveSection' },
        { id: 'diplodocTocTree.copyLink', action: 'copyLink' },
    ];

    for (const w of helperWrappers) {
        context.subscriptions.push(
            vscode.commands.registerCommand(w.id, async (element?: TreeElement) => {
                await callHelperAction(w.action, getFolderPathFromElement(element));
                provider?.refresh(); // Обновляем дерево после действия
            })
        );
    }

    // ... (остальной ваш код: watcher, openFile и т.д.) ...
    console.log('[diplodoc-toc-tree] activated');
}

export function deactivate() {
    provider = undefined;
    treeView = undefined;
    helperApi = undefined;
}
```

---

### Почему это лучшее решение?

1. **Типобезопасность:** Если вы добавите новый аргумент в `createSection` в будущем, TypeScript в `diplodoc-toc-tree` сразу подсветит ошибку. Больше никаких "магических строк".
2. **Производительность:** Вызов `helperApi.createSection(uri)` идет напрямую к функции, минуя накладные расходы диспетчера команд VS Code (`executeCommand`).
3. **Изоляция:** Вы можете менять внутренние ID команд (например, переименовать `diplodoc-helper.section.create` в `diplodoc-helper.section.add`), и `diplodoc-toc-tree` **вообще не узнает об этом**, так как он общается только со стабильным интерфейсом `DiplodocHelperAPI`.
4. **Уже настроено:** В вашем `package.json` уже есть `"extensionDependencies": ["paulyestchick.diplodochelper"]`. Это гарантирует, что VS Code активирует `diplodochelper` *до* того, как начнет активировать `diplodoc-toc-tree`, поэтому `getExtension().activate()` сработает надежно.

### Что делать дальше?
1. Создайте `api.ts` в `diplodochelper` и верните объект из `activate`.
2. Постепенно заменяйте в этом объекте `executeCommand` на прямые вызовы `await module.load().run(...)`, по мере того как вы мигрируете команды в `plugins/`.
3. Скопируйте интерфейс в `diplodoc-toc-tree` и обновите `extension.ts` по образцу выше.

{% include [legend](./page-legend.md) %}
