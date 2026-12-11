---
title: 1.1.5. Служебные папки
sectionType: Page
pureTitle: 1.1.5. Служебные папки
sectionIndex: ""
---


## Что переносим из DiplodocHelper

Помимо `plugins/`, `package.json` и `plugins.config.yaml`, из репозитория DiplodocHelper в проект переносятся служебные папки:

| Папка      | Назначение                                      | Обязательна |
| ---------- | ----------------------------------------------- | ----------- |
| `plugins/` | Node-скрипты пайплайна                          | **да**      |
| `.vscode/` | Задачи, launch-конфиги, вспомогательные скрипты | **да**      |
| `server/`  | HTTP-сервер комментариев + админка              | нет         |
| `config/`  | Менеджер конфигурации VSIX-расширения           | нет         |
| `contrib/` | Исходники команд и меню VSIX-расширения         | нет         |

## Почему `server/`, `config/`, `contrib/` опциональны

- **`server/`** — система комментариев к документам. В `plugins.config.yaml` модуль `comments` выключен:

  ```yaml
  - module: comments
    enabled: false
  ```

  Включай, только если нужна обратная связь от читателей.

- **`config/`** — модуль чтения настроек `diplodoc-helper.*` и `docbuilder.*` из `.vscode/settings.json`. Это **исходник VSIX-расширения**, а не проекта. В проекте расширение работает уже в собранном виде (VSIX установлен на шаге 3).

- **`contrib/`** — исходники команд (`diplodoc-helper.createSection`, `diplodoc-helper.reindexFigures`, `diplodoc-helper.generateContextmap` и др.). По той же причине: в проекте используется собранный VSIX, а не исходники.

## Как скопировать

### Linux / macOS

```bash
# обязательные
cp -r /path/to/diplodocHelper/plugins  ./
cp -r /path/to/diplodocHelper/.vscode  ./

# опциональные
cp -r /path/to/diplodocHelper/server   ./
cp -r /path/to/diplodocHelper/config   ./
cp -r /path/to/diplodocHelper/contrib  ./
```

### Windows PowerShell

```powershell
Copy-Item -Recurse diplodocHelper\plugins  .\plugins
Copy-Item -Recurse diplodocHelper\.vscode  .\.vscode

Copy-Item -Recurse diplodocHelper\server   .\server
Copy-Item -Recurse diplodocHelper\config   .\config
Copy-Item -Recurse diplodocHelper\contrib  .\contrib
```

> `.vscode` — скрытая папка (начинается с точки). В проводнике Windows включи «Показать скрытые элементы», иначе её не увидишь.

## Что внутри каждой папки

### `plugins/` — Node-скрипты пайплайна

Точка входа — `plugins/run-pipeline.js`. Читает `plugins.config.yaml` и последовательно выполняет стадии:

- **pre** — `cleanBuild`, `collectCatalog`, `renderModules`, `emitModulesTable`, `emitFeatureMap`, `reindexFigures`, `reindexFootnotes`, `helpMap`, `contexts`, `helptags`, `abbrs`, `terms`, `createFigureContent` и др.;
- **build** — `diplodocBuild` (вызов `@diplodoc/cli`);
- **post** — `miniTocLevels`, `featureMapInject`, `footnoteAnchors`, `tocCleanMode`, `cleanupServiceFiles`.

Список модулей и их опции — в `plugins.config.yaml`. Включать/отключать можно через `enabled: true|false` у каждого модуля.

### `.vscode/` — рабочая обвязка

| Файл                                                                              | Назначение                                                                                                                                                                    |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tasks.json`                                                                      | Задачи: «1. Собрать документацию», «2. Открыть (локальный сервер)», «2. Открыть (локальный файл)», «5. docker: build image», «7. Экспорт в PDF», «0.9 stop-all-servers» и др. |
| `launch.json`                                                                     | Конфигурации запуска — обёртки над задачами (через `preLaunchTask` + `noop.js`)                                                                                               |
| `settings.json`                                                                   | `docbuilder.port`, `docbuilder.imageName`, `docbuilder.containerName`, `diplodoc-helper.*`, `featureMap.docsProjectRoot`                                                      |
| `scripts/open-url.js`                                                             | Дожидается, пока URL отдаст реальный контент (не `Index of /`), и открывает его в браузере                                                                                    |
| `scripts/open-url-delayed.js`                                                     | Открытие URL с задержкой                                                                                                                                                      |
| `scripts/open-file.js`                                                            | Открытие локального файла в системном просмотрщике                                                                                                                            |
| `scripts/start-http-server.js`                                                    | Поднимает `http-server` на `./build`                                                                                                                                          |
| `scripts/kill-port.js`                                                            | Освобождает порт (`npx kill-port`)                                                                                                                                            |
| `scripts/check-docker.js`                                                         | Проверяет, что Docker Desktop запущен                                                                                                                                         |
| `scripts/docker-run.js`, `stop-docker-container.js`, `remove-docker-container.js` | Управление Docker-контейнером                                                                                                                                                 |
| `scripts/noop.js`                                                                 | Пустой скрипт-заглушка для `launch.json`                                                                                                                                      |
| `scripts/sleep.js`                                                                | Пауза для пайплайнов                                                                                                                                                          |

**Обязательно поправь** `settings.json`:

```json
{
  "docbuilder.port": 5051,
  "featureMap.docsProjectRoot": "ПУТЬ_К_ТВОЕМУ_ПРОЕКТУ/docs"
}
```

`docbuilder.port` используется в `${config:docbuilder.port}` внутри `tasks.json` и в `open-url.js` — если меняешь, поменяй в одном месте (settings), а задачи подхватят.

### `server/` — комментарии (опционально)

Мини-сервер на `node:sqlite` (нужен **Node 24+**, иначе упадёт при старте).

| Файл                                                    | Назначение                                                                    |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `server.js`                                             | HTTP-сервер: `/api/threads`, `/api/comments`, `/api/admin/emails`, `/admin/*` |
| `admin/index.html`, `admin/admin.css`, `admin/admin.js` | SPA админки (логин, треды, комментаторы)                                      |
| `admin/templates/*.html`                                | Шаблоны карточек и модалок                                                    |
| `allowed-emails.json`                                   | Seed-список разрешённых email — заменяется на свой                            |

Запуск: `node ./server/server.js` (порт `PORT`, по умолчанию `5050`). Токен модератора при первом входе создаётся автоматически и показывается в консоли; далее хранится в `data/admin-token.txt`.

### `config/` — конфигурация VSIX-расширения

| Файл                       | Назначение                                                         |
| -------------------------- | ------------------------------------------------------------------ |
| `diplodoc.config.js`       | Загрузка конфигурации из workspace (`.vscode/settings.json`) и CLI |
| `diplodoc.config.model.ts` | TS-модель конфигурации                                             |
| `vscode.config.manager.js` | Синглтон-менеджер конфигурации внутри VS Code                      |

Используется только когда расширение запускается из исходников.

### `contrib/` — команды и меню VSIX

| Файл          | Назначение                                                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `commands.ts` | Реестр команд (`diplodoc-helper.createSection`, `.deleteSection`, `.renameSection`, `.reindexFigures`, `.generateContexts`, `.generateHelpMaps`, `.generateContextmap`, `.linter.abbrs` и др.) |
| `build.ts`    | Сборка `contributes` для `package.json` расширения                                                                                                                                             |

Используется только при сборке VSIX.

## Проверка

```bash
test -d plugins  && echo "plugins OK"
test -d .vscode  && echo ".vscode OK"
test -f package.json && echo "package.json OK"
test -f plugins.config.yaml && echo "plugins.config.yaml OK"

# опциональные
test -d server   && echo "server OK (опционально)"
test -d config   && echo "config OK (опционально)"
test -d contrib  && echo "contrib OK (опционально)"
```

Ожидаемо минимум:

```
plugins OK
.vscode OK
package.json OK
plugins.config.yaml OK
```

## Если папки уже есть в репозитории — зачем их копировать?

Потому что при клонировании шаблона `static-template` создаётся только папка `docs/` (контент). Служебная обвязка (задачи, скрипты, плагины, конфиги) живёт в DiplodocHelper и переносится отдельно. Копирование — самый простой способ получить её без ручного пересоздания файлов.

Если по каким-то причинам копировать нельзя, все файлы есть в репозитории DiplodocHelper; минимально достаточно `plugins/`, `.vscode/`, `package.json`, `plugins.config.yaml` — без `server/`, `config/`, `contrib/` проект собирается и работает.