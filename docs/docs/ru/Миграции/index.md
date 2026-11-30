# Оставшиеся плагины для миграции на ModuleDef

> **Цель:** Перевести все команды расширения `paulyestchick.diplodochelper` из папки `src/commands/` в подпапки `src/plugins/`, создав массив `ModuleDef`, чтобы иметь возможность запускать функционал из-вне vsix (через CLI, Docker, другие расширения).
>
> **Шаблон ревизии:** `plugins.config.local.yaml` & `plugins.config.ci.yaml`.
>
> **Дата последней актуализации:** 29 ноября 2026 г.

---

## 1. Единый реестр модулей (отсортирован по `ModuleDef name`)

> **Легенда статусов:**
> - ✅ — `ModuleDef` создан, зарегистрирован в `createRegistry()`, команда-обёртка в `commands/` делегирует в plugin.
> - 🟡 — `ModuleDef` создан, но **ещё не зарегистрирован** в `createRegistry()` (требуется правка `modules.ts`).
> - 🔴 — `ModuleDef` отсутствует, вся логика всё ещё в `commands/`.
> - ⚪ — Не нуждается в миграции (UI-only / инфраструктурный).

| №   | Группа / Модуль        | `ModuleDef` name       | `defaultOrder` | Команда в `package.json`                  | Файл ModuleDef                                                              | Статус |
| --- | ---------------------- | ---------------------- | -------------- | ----------------------------------------- | --------------------------------------------------------------------------- | ------ |
| 1   | `abbr.add`             | `abbr.add`             | 950            | `diplodoc-helper.abbr.Add`                | `src/plugins/abbrs/abbr.add.module.ts`                                      | ✅      |
| 2   | `abbr.generate`        | `abbr.generate`        | 951            | `diplodoc-helper.generateAbbrs`           | `src/plugins/abbrs/abbr.generate.module.ts`                                 | ✅      |
| 3   | `abbrTitles`           | `abbrTitles`           | 10             | —                                         | `src/plugins/abbrs/abbrs.injector.module.ts`                                | ✅      |
| 4   | `breadcrumb`           | `breadcrumb`           | 35             | `diplodoc-helper.generateBreadcrumbs`     | `src/plugins/breadcrumb/breadcrumb.module.ts`                               | ✅      |
| 5   | `buildPageLegend`      | `buildPageLegend`      | 20             | —                                         | `src/plugins/docs-registry/build-page-legend/build-page-legend.module.ts`   | ✅      |
| 6   | `cleanBuild`           | `cleanBuild`           | 5              | —                                         | `src/plugins/cli/cleanBuild.module.ts`                                      | ✅      |
| 7   | `cleanupServiceFiles`  | `cleanupServiceFiles`  | 99             | —                                         | `src/plugins/cli/cleanupServiceFiles.module.ts`                             | ✅      |
| 8   | `collectCatalog`       | `collectCatalog`       | 10             | —                                         | `src/plugins/docs-registry/collect-catalog/collect-catalog.module.ts`       | ✅      |
| 9   | `comments`             | `comments`             | 45             | —                                         | `src/plugins/comments/comments.module.ts`                                   | ✅      |
| 10  | `content.duplicate`    | `content.duplicate`    | 971            | `diplodoc-helper.duplicateContent`        | `src/plugins/content/content.duplicate.module.ts`                           | ✅      |
| 11  | `content.move`         | `content.move`         | 970            | `diplodoc-helper.moveContent`             | `src/plugins/content/content.move.module.ts`                                | ✅      |
| 12  | `context.delete`       | `context.delete`       | 921            | `diplodoc-helper.context.Delete`          | `src/plugins/context/context.delete.module.ts`                              | ✅      |
| 13  | `context.generate`     | `context.generate`     | 922            | `diplodoc-helper.generateContexts`        | `src/plugins/context/context.generate.module.ts`                            | ✅      |
| 14  | `context.update`       | `context.update`       | 920            | `diplodoc-helper.context.Update`          | `src/plugins/context/context.update.module.ts`                              | ✅      |
| 15  | `context.wipe`         | `context.wipe`         | 923            | `diplodoc-helper.wipeEmptyDirectories`    | `src/plugins/context/context.wipe.module.ts`                                | ✅      |
| 16  | `contexttags`          | `contexttags`          | 40             | —                                         | `src/plugins/context-tags/context-tags.module.ts`                           | ✅      |
| 17  | `contexts`             | `contexts`             | 64             | `diplodoc-helper.generateContexts`        | `src/plugins/contexts/contexts.module.ts`                                   | ✅      |
| 18  | `copyMdeditFixes`      | `copyMdeditFixes`      | 32             | —                                         | `src/plugins/cli/copyMdeditFixes.module.ts`                                 | ✅      |
| 19  | `createFigureContent`  | `createFigureContent`  | 69             | —                                         | `src/plugins/figures/figures.module.ts`                                     | ✅      |
| 20  | `diplodocBuild`        | `diplodocBuild`        | 10             | —                                         | `src/plugins/cli/diplodocBuild.module.ts`                                   | ✅      |
| 21  | `emitFeatureMap`       | `emitFeatureMap`       | 50             | —                                         | `src/plugins/docs-registry/emit-feature-map/emit-feature-map.module.ts`     | ✅      |
| 22  | `emitModulesTable`     | `emitModulesTable`     | 40             | —                                         | `src/plugins/docs-registry/emit-modules-table/emit-modules-table.module.ts` | ✅      |
| 23  | `featureMapInject`     | `featureMapInject`     | 2              | —                                         | `src/plugins/docs-registry/emit-feature-map/feature-map.injector.module.ts` | ✅      |
| 24  | `file.delete`          | `file.delete`          | 980            | `diplodoc-helper.file.delete`             | `src/plugins/file/file.delete.module.ts`                                    | ✅      |
| 25  | `footnote.add`         | `footnote.add`         | 954            | `diplodoc-helper.footnote.add`            | `src/plugins/footnote/footnote.add.module.ts`                               | ✅      |
| 26  | `footnoteAnchors`      | `footnoteAnchors`      | 5              | —                                         | `src/plugins/footnoteAnchors/footnoteAnchors.module.ts`                     | ✅      |
| 27  | `footnoteList`         | `footnoteList`         | 26             | —                                         | `src/plugins/reportFootnoteList/footnoteList.module.ts`                     | ✅      |
| 28  | `footnoteNumbering`    | `footnoteNumbering`    | 25             | —                                         | `src/plugins/footnoteNumbering/footnoteNumbering.module.ts`                 | ✅      |
| 29  | `ganttFixScroll`       | `ganttFixScroll`       | 50             | —                                         | `src/plugins/roadMap/ganttFixScroll.module.ts`                              | ✅      |
| 30  | `gost.add`             | `gost.add`             | 960            | `diplodoc-helper.gost.Add`                | `src/plugins/gosts/gost.add.module.ts`                                      | ✅      |
| 31  | `gost.insert`          | `gost.insert`          | 961            | `diplodoc-helper.gost.Insert`             | `src/plugins/gosts/gost.insert.module.ts`                                   | ✅      |
| 32  | `gosts`                | `gosts`                | 68             | —                                         | `src/plugins/gosts/gosts.module.ts`                                         | ✅      |
| 33  | `gostsInject`          | `gostsInject`          | 30             | —                                         | `src/plugins/gosts/gosts.injector.module.ts`                                | ✅      |
| 34  | `helpMap`              | `helpMap`              | 62             | `diplodoc-helper.generateHelpMaps`        | `src/plugins/helpMap/helpmap.module.ts`                                     | ✅      |
| 35  | `helptag.delete`       | `helptag.delete`       | 912            | `diplodoc-helper.helptag.Delete`          | `src/plugins/helptag/helptag.delete.module.ts`                              | ✅      |
| 36  | `helptag.update`       | `helptag.update`       | 911            | `diplodoc-helper.helptag.Update`          | `src/plugins/helptag/helptag.update.module.ts`                              | ✅      |
| 37  | `helptags`             | `helptags`             | 65             | —                                         | `src/plugins/helptags/helptags.module.ts`                                   | ✅      |
| 38  | `image.paste`          | `image.paste`          | 941            | `diplodoc-helper.pasteImageFromClipboard` | `src/plugins/clipboard/image.paste.module.ts`                               | ✅      |
| 39  | `image.paste.list`     | `image.paste.list`     | 944            | `diplodoc-helper.pasteImageFromList`      | `src/plugins/clipboard/image.paste.list.module.ts`                          | ✅      |
| 40  | `installScripts`       | `installScripts`       | 999            | `diplodoc-helper.installScripts`          | `src/plugins/installer/install.scripts.module.ts`                           | ✅      |
| 41  | `jsonToMdTable`        | `jsonToMdTable`        | 90             | —                                         | `src/plugins/json-to-md/json-to-md.module.ts`                               | ✅      |
| 42  | `link.addAnchor`       | `link.addAnchor`       | 943            | `diplodoc-helper.link.addAnchor`          | `src/plugins/link/link.addAnchor.module.ts`                                 | ✅      |
| 43  | `link.copy`            | `link.copy`            | 940            | `diplodoc-helper.copyLink`                | `src/plugins/clipboard/link.copy.module.ts`                                 | ✅      |
| 44  | `link.paste`           | `link.paste`           | 942            | `diplodoc-helper.pasteLink`               | `src/plugins/link/link.paste.module.ts`                                     | ✅      |
| 45  | `linter.abbrs`         | `linter.abbrs`         | 931            | `diplodoc-helper.linter.abbrs`            | `src/plugins/linter/linter.abbrs.module.ts`                                 | ✅      |
| 46  | `linter.links`         | `linter.links`         | 930            | `diplodoc-helper.linter.links`            | `src/plugins/linter/linter.links.module.ts`                                 | ✅      |
| 47  | `linter.terms`         | `linter.terms`         | 932            | `diplodoc-helper.linter.terms`            | `src/plugins/linter/linter.terms.module.ts`                                 | ✅      |
| 48  | `periodicStat`         | `periodicStat`         | 63             | —                                         | `src/plugins/reportPeriodicStat/periodicStat.module.ts`                     | ✅      |
| 49  | `periodicTable`        | `periodicTable`        | 55             | `diplodoc-helper.generateContextmap`      | `src/plugins/reportPeriodicTable/periodicTable.module.ts`                   | ✅      |
| 50  | `periodicTableContext` | `periodicTableContext` | 65             | `diplodoc-helper.generateContextmap`      | `src/plugins/reportPeriodicTableContext/periodicTableContext.module.ts`     | ✅      |
| 51  | `periodicTableHelpTag` | `periodicTableHelpTag` | 60             | `diplodoc-helper.generateContextmap`      | `src/plugins/reportPeriodicTableHelpTag/periodicTableHelpTag.module.ts`     | ✅      |
| 52  | `reindexDirectories`   | `reindexDirectories`   | 62             | `diplodoc-helper.reindexDirectories`      | `src/plugins/reindexer/reindexer.directories.module.ts`                     | 🟡      |
| 53  | `reindexFigures`       | `reindexFigures`       | 60             | `diplodoc-helper.reindexFigures`          | `src/plugins/reindexer/reindexer.figures.module.ts`                         | ✅      |
| 54  | `reindexFootnotes`     | `reindexFootnotes`     | 61             | `diplodoc-helper.reindexFootnotes`        | `src/plugins/reindexer/reindexer.footnotes.module.ts`                       | ✅      |
| 55  | `renderModules`        | `renderModules`        | 30             | —                                         | `src/plugins/docs-registry/render-modules/render-modules.module.ts`         | ✅      |
| 56  | `roadMap`              | `roadMap`              | 70             | —                                         | `src/plugins/roadMap/roadMap.module.ts`                                     | ✅      |
| 57  | `section.add`          | `section.add`          | 900            | `diplodoc-helper.section.create`          | `src/plugins/section/section.add.module.ts`                                 | ✅      |
| 58  | `section.delete`       | `section.delete`       | 903            | `diplodoc-helper.deleteSection`           | `src/plugins/section/section.delete.module.ts`                              | ✅      |
| 59  | `section.move`         | `section.move`         | 902            | `diplodoc-helper.moveSection`             | `src/plugins/section/section.move.module.ts`                                | ✅      |
| 60  | `section.rename`       | `section.rename`       | 901            | `diplodoc-helper.renameSection`           | `src/plugins/section/section.rename.module.ts`                              | ✅      |
| 61  | `smart.delete`         | `smart.delete`         | 981            | `diplodoc-helper.smart.delete`            | `src/plugins/smart/smart.delete.module.ts`                                  | ✅      |
| 62  | `term.add`             | `term.add`             | 952            | `diplodoc-helper.term.Add`                | `src/plugins/terms/term.add.module.ts`                                      | ✅      |
| 63  | `term.generate`        | `term.generate`        | 953            | `diplodoc-helper.generateTerms`           | `src/plugins/terms/term.generate.module.ts`                                 | ✅      |
| 64  | `termTitles`           | `termTitles`           | 20             | —                                         | `src/plugins/terms/terms.injector.module.ts`                                | ✅      |
| 65  | `terms`                | `terms`                | 67             | —                                         | `src/plugins/terms/terms.module.ts`                                         | ✅      |
| 66  | `tocCleanMode`         | `tocCleanMode`         | 70             | —                                         | `src/plugins/tocCleanMode/tocCleanMode.module.ts`                           | ✅      |
| 67  | `yaml.format`          | `yaml.format`          | 990            | `diplodoc-helper.yaml.format`             | `src/plugins/yaml/yaml.format.module.ts`                                    | ✅      |

---

## 2. Что ещё требует внимания

### 2.1. 🟡 Модули, созданные, но не зарегистрированные в `createRegistry()`

| Модуль               | Файл ModuleDef                                          | Действие                                                                                |
| -------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `reindexDirectories` | `src/plugins/reindexer/reindexer.directories.module.ts` | Добавить импорт и `r.register(reindexDirectoriesModule)` в `src/plugins/cli/modules.ts` |

### 2.2. 🔴 Команды, у которых нет `ModuleDef`

> На текущий момент **все команды** из `package.json` имеют соответствующий `ModuleDef`. Команд, требующих миграции с нуля, не осталось.

### 2.3. ⚪ Команды, которые не требуют миграции

| Команда                    | Причина                                                              |
| -------------------------- | -------------------------------------------------------------------- |
| `diplodoc-helper.settings` | Чисто VS Code UI (`executeCommand('workbench.action.openSettings')`) |

### 2.4. 🟡 Вспомогательные файлы `commands/` (нужно перенести в `plugins/utils/`)

Эти файлы не являются командами, но содержат бизнес-логику, которая используется мигрированными модулями. Они должны быть перенесены в `src/plugins/utils/` для завершения архитектуры.

| Файл                                                  | Назначение                                                                                                                                      | Зависимости                                             |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `diplodoc-helper.files.js`                            | `findFiles`, `findDirectories`, `removeFileOrDirectory`, `isTargetInDeletedTree`                                                                | `file.delete`, `smart.delete`, `content.*`, `linter.*`  |
| `diplodoc-helper.links.md.js`                         | `parseMarkdownLinks`, `updateLinksInContent`, `updateLinksAfterDelete`, `updateLinksAfterRename`                                                | `file.delete`, `smart.delete`, `content.*`, `section.*` |
| `diplodoc-helper.links.coder.js`                      | `decodeLinkPath`, `encodePathSegments`                                                                                                          | `links.md`, `content.figure.moveAssets`                 |
| `diplodoc-helper.file.md.js`                          | `findReferencesToMdFile`, `findReferencesToMdSection`, `buildMdFileReferences`                                                                  | `file.delete`, `smart.delete`                           |
| `diplodoc-helper.fs.access.js`                        | `checkWriteAccess`, `checkDeleteAccess`, `computeUpdatedLinks`                                                                                  | `file.delete`                                           |
| `diplodoc-helper.string.js`                           | `truncateMiddle`                                                                                                                                | `vscode.message.builder`                                |
| `vscode.message.builder.js`                           | `MessageBuilder`, `SectionDeleteMessageBuilder`, `FileDeleteMessageBuilder`                                                                     | `file.delete`, `smart.delete`, `section.delete`         |
| `vscode.prompts.js`                                   | `promptSection`, `promptSectionType`, `promptSectionName`, `promptSectionIndex`                                                                 | `section.add`, `section.rename`                         |
| `vscode.prompts.imagePicker.js`                       | `showImagePicker`                                                                                                                               | `image.paste.list`                                      |
| `vscode.FindFiles.js`                                 | `FindMdFiles` (через `vscode.workspace.findFiles`)                                                                                              | `image.paste.list`                                      |
| `vscode.quickpick.mdhierarchy.js`                     | `selectTargetDirectory`, `selectTargetDirectoryWithCandidates`                                                                                  | `section.move`, `linter.links.picker`                   |
| `vscode.quickpick.mdanchor.js`                        | `selectInsertPosition`                                                                                                                          | `section.move`                                          |
| `vscode.quickpick.collectLinkTargets.js`              | `collectLinkTargets`                                                                                                                            | `linter.links.picker`                                   |
| `vscode.linter.links.picker.js`                       | `pickAndReplace`                                                                                                                                | `linter.links`                                          |
| `vscode.linter.links.findCandidateFiles.js`           | `findCandidateFiles`                                                                                                                            | `linter.links.picker`                                   |
| `vscode.linter.links.replaceLinkInContent.js`         | `replaceLinkInContent`                                                                                                                          | `linter.links.picker`                                   |
| `vscode.linter.links.brokenLinkCodeActionProvider.js` | `BrokenLinkCodeActionProvider`                                                                                                                  | CodeAction provider                                     |
| `vscode.abbr.CodeActionProvider.js`                   | `AbbrCodeActionProvider`                                                                                                                        | CodeAction provider                                     |
| `vscode.abbr.Highlighter.js`                          | `AbbrHighlighter`                                                                                                                               | TextEditor decoration                                   |
| `vscode.term.CodeActionProvider.js`                   | `TermCodeActionProvider`                                                                                                                        | CodeAction provider                                     |
| `vscode.term.Highlighter.js`                          | `TermHighlighter`                                                                                                                               | TextEditor decoration                                   |
| `diplodoc-helper.cursor.Context.js`                   | `getCursorContext`, `indentMultilinedText`                                                                                                      | `link.paste`, `image.paste`, `yaml.format`              |
| `diplodoc-helper.content.anchors.js`                  | `collectMovedAnchorIds`, `isLinkToSourceDocument`                                                                                               | `content.move`, `content.duplicate`                     |
| `diplodoc-helper.content.figure.validate.js`          | `findFigureBlocks`, `validateFigureIntegrity`, `getFiguresFullyInside`                                                                          | `content.move`                                          |
| `diplodoc-helper.content.figure.moveAssets.js`        | `moveFigureAssets`, `commitMovedAssets`, `rollbackMovedAssets`, `duplicateLocalAssets`, `adaptFragmentWithRemap`, `computeInDocumentRemapEdits` | `content.move`, `content.duplicate`                     |
| `diplodoc-helper.content.transfer.js`                 | `isDocumentAlreadyOpen`, `pickTargetMdFile`, `pickInsertMode`, `insertIntoTargetDocument`                                                       | `content.move`, `content.duplicate`                     |

---

## 3. План действий

### 3.1. Регистрация 🟡-модулей в `createRegistry()`

Добавить в `src/plugins/cli/modules.ts` импорт и вызов `r.register(reindexDirectoriesModule)`.

### 3.2. Создание конфигурационных файлов пайплайна

Создать два файла:

- `plugins.config.local.yaml` — для локальной разработки техписом.
- `plugins.config.ci.yaml` — для Docker/CI (`projects/MES/Dockerfile`).

Оба файла должны включать **все ✅-модули** из таблицы 1, сгруппированные по фазам (`pre` / `build` / `post`).

### 3.3. Перенос вспомогательных файлов

Перенести все файлы из таблицы 2.4 в `src/plugins/utils/` и обновить импорты в зависимых модулях.

### 3.4. Финальная очистка

- Удалить устаревшие файлы из `commands/`, которые остались после переноса.
- Обновить `installer.config.js` — оставить только `src/server` и клиентские ассеты (`feature-map.client.js`, `feature-map.css`).
- Проверить, что `projects/MES/Dockerfile` корректно отрабатывает `node ./plugins/run-pipeline.js --stage=all`.

---

## 4. Итоговая статистика

| Категория                             | Количество |
| ------------------------------------- | ---------- |
| ✅ Полностью мигрированных модулей     | 66         |
| 🟡 Создано, но не зарегистрировано     | 1          |
| 🔴 Требуют миграции с нуля             | 0          |
| 🟡 Вспомогательных файлов для переноса | ~26        |
| ⚪ Не требуют миграции                 | 1          |
| **Всего модулей в реестре**           | **67**     |

---

## 5. Связанные документы

- `docs/PIPELINE.md` — описание архитектуры пайплайна.
- `src/plugins/cli/types.ts` — контракт `ModuleDef` и `ModuleImpl`.
- `src/plugins/cli/modules.ts` — точка регистрации всех модулей.
- `src/plugins/cli/pipeline.constants.ts` — `DEFAULT_PIPELINE` (fallback при отсутствии конфига).