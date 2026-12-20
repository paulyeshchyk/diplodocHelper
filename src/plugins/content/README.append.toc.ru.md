---
title: Модуль. Добавление в содержание
sectionType: Page
pureTitle: Добавление в содержание
context: content, append, toc, yaml, vscode-ui, pre-processing, markdown
---

|               |                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID            | [1.1-XXX](../../%D0%A1%D0%BE%D0%B3%D0%BB%D0%B0%D1%88%D0%B5%D0%BD%D0%B8%D1%8F/index.md#identifikaciya-modulej)                                                      |
| Идентификатор | `content.append`                                                                                                                                                   |
| Наименование  | Добавление в содержание                                                                                                                                            |
| Слой          | [vscode-ui](../%D0%A1%D0%BB%D0%BE%D0%B8layer/VsCodeUi/index.md#naznachenie) / [pre-processing](../%D0%A1%D0%BB%D0%BE%D0%B8layer/PreProcessing/index.md#naznachenie) |
| Расположение  | `src/commands/diplodoc-content.append.js`                                                                                                                          |
| Точка входа   | `ux_append_content(uri)`                                                                                                                                           |
| Версия        | `1.55.0`                                                                                                                                                           |
| Назначение    | Добавляет выбранный файл или папку в `toc.yaml` Diplodoc-проекта; при отсутствии `toc.yaml` создаёт его вместе с `index.yaml` и `index.md`                         |

{: .page-legend }

## Назначение

`content.append` — пользовательская команда, которая «включает» выбранный в Explorer файл или папку в содержание Diplodoc-проекта. Пользователь кликает ПКМ на `.md`-файле или папке → выбирает **Diplodoc → Добавить в содержание** — и в ближайшем родительском `toc.yaml` появляется запись на этот элемент. Если `toc.yaml` в родителе ещё нет — он создаётся вместе с `index.yaml` и `index.md` (Diplodoc-трио), чтобы папка сразу собиралась без ручных правок.

Для папки рекурсия: `toc.yaml` создаётся и в самой папке, и во всех её потомках; только что созданные `toc.yaml` сразу наполняются ссылками на прямых детей (`.md`-файлы и подпапки), чтобы не ходить по папкам вручную.

Без модуля для той же операции пришлось бы:

1. Открыть `toc.yaml` родителя и дописать туда `{name, href, include}` вручную.
2. Если `toc.yaml` в родителе нет — создать его.
3. Если `toc.yaml` в родителе есть, но нет `index.yaml`/`index.md` — вспомнить, что Diplodoc требует трио.
4. Для папки — рекурсивно пройтись по всем подпапкам и создать/дополнить `toc.yaml` в каждой.

## Применение

**Когда использовать:** нужно включить в содержание один `.md`-файл или папку с `.md`-файлами; папка ещё не оформлена как раздел (для этого — [`section.convert.toSection`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%9A%D0%BE%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B0%D1%86%D0%B8%D1%8F%D0%92%D1%80%D0%B0%D0%B7%D0%B4%D0%B5%D0%BB/index.md)).

**Когда НЕ использовать:** файл не `.md` (модуль пропустит с предупреждением); нужно пересобрать содержание по всему проекту — лучше `reindexer.directories`.

**Альтернативы:**
- Ручное редактирование `toc.yaml` — 1–2 минуты на один файл, ошибки в `include`/`href` не редкость.
- `section.Create` — создаёт новую пустую секцию; `content.append` работает с уже существующим контентом.

**Типичный сценарий:** в Explorer ПКМ на папке `adr/` (внутри три `.md`) → **Diplodoc → Добавить в содержание** → в `toc.yaml` родителя появляется запись про `adr`, в `adr/toc.yaml` — три записи про `.md`, рядом появляются `adr/index.yaml`, `adr/index.md`.

## Как это работает

```mermaid
flowchart TB
    subgraph entry[VS Code]
        CMD["ux_append_content(uri)"]
    end
    subgraph core[content.append]
        DETECT["run: file / folder?"]
        FILE["handleFile"]
        FOLDER["handleFolder"]
    end
    subgraph toc[Работа с YAML]
        PARSE["TocYamlParse"]
        ADD["TocYamlAddItem"]
        WRITE["TocYamlWrite"]
        TRIO["TocYamlEnsureExists +<br/>FolderIndexYamlCreate +<br/>FolderIndexMdCreate"]
    end
    subgraph recurs[Рекурсия]
        REC["ensureFolderTocRecursive"]
    end
    subgraph fs[Артефакты]
        T["toc.yaml"]
        IY["index.yaml"]
        IMD["index.md"]
    end
    CMD --> DETECT
    DETECT -->|file| FILE
    DETECT -->|folder| FOLDER
    FILE --> TRIO
    FOLDER --> TRIO
    TRIO --> T
    TRIO --> IY
    TRIO --> IMD
    FILE --> ADD
    FOLDER --> ADD
    FOLDER --> REC
    ADD --> PARSE
    ADD --> WRITE
    REC --> TRIO
    REC --> ADD
```

### Фаза 1. Валидация входа

```js
const fsPath = options.fsPath || (options.uri && options.uri.fsPath);
if (!fsPath) { ui.warn('[content-append] не указан путь'); return; }
if (!fs.existsSync(fsPath)) { ui.warn('[content-append] путь не существует'); return; }
```

Если `fsPath` — файл, идёт ветка `handleFile`; если папка — `handleFolder`.

### Фаза 2. `handleFile` — файл → в родительский `toc.yaml`

- Проверка `*.md`; иначе `warn` и выход.
- `ensureTrioInFolder(parentDir, tocPath)`: если `toc.yaml` в родителе **ещё нет** — создаём `toc.yaml` (`{title, href: index.yaml}`) + `index.yaml` + `index.md`. `title` в `toc.yaml` = `humanize(имяПапки)`, в `index.*` = сырое имя папки.
- `TocYamlAddItem(tocPath, {name: humanize(filename), href: filename})` — добавление с дедупликацией по `href`.

### Фаза 3. `handleFolder` — папка → в родительский `toc.yaml` + рекурсия

- `ensureTrioInFolder(parentDir, tocPath)` — если родительский `toc.yaml` отсутствует, создаём его + `index.yaml` + `index.md`.
- `TocYamlAddItem(tocPath, TocYamlMakeFolderItem(humanize(folderName), folderName))` → entry вида:
  ```yaml
  - name: Adr
    href: adr/index.md
    include:
      path: adr/toc.yaml
      mode: link
  ```
- `ensureFolderTocRecursive(folderPath)` — обход папки:
  1. если `toc.yaml` нет — создаём трио (`toc.yaml` + `index.yaml` + `index.md`), `title` в `toc.yaml` = `humanize(имяПапки)`, в `index.*` = сырое имя;
  2. если `toc.yaml` был только что создан — сразу наполняем его: сначала `.md`-файлы (по алфавиту), потом подпапки (по алфавиту). `index.md`/`index.yaml`/`toc.yaml`, `.hidden`, `_assets` — пропускаются;
  3. рекурсивно идём в подпапки (только те, что существовали до обхода).

### Фаза 4. Запись

Все правки YAML — через `yaml.base.js` (`js-yaml`):

- `TocYamlEnsureExists(folderPath, title)` — создать `toc.yaml` вида `{title, href: index.yaml}`.
- `TocYamlParse` / `TocYamlWrite` — чтение/запись с сохранением порядка ключей (`sortKeys: false`).
- `TocYamlAddItem` — добавить item с дедупликацией по `href`.
- `TocYamlMakeFileItem` / `TocYamlMakeFolderItem` — генерация `{name, href}` / `{name, href, include}`.
- `FolderIndexYamlCreate` / `FolderIndexMdCreate` — создать `index.yaml` (`{title, href: index.html}`) и `index.md` (frontmatter `title`, `sectionType: Page`).

### Файлы модуля

| Файл                                                   | Ответственность                                                        |
| ------------------------------------------------------ | ---------------------------------------------------------------------- |
| `src/commands/diplodoc-content.append.js`              | `ux_append_content` — оркестратор                                      |
| `src/plugins/content/append.module.ts`                 | `ModuleDef` (`contentAppendModule`)                                    |
| `src/plugins/content/append.js`                        | `run` — маршрутизация file/folder                                      |
| `src/plugins/content/append.toc.js`                    | `humanize`, `ensureFolderTocRecursive`                                 |
| `src/plugins/utils/yaml.base.js`                       | `TocYamlEnsureExists`, `TocYamlAddItem`, `FolderIndexYamlCreate`, `FolderIndexMdCreate` |

## Режимы работы

### VS Code

| Команда                              | Заголовок                 | Где появляется                                       |
| ------------------------------------ | ------------------------- | ---------------------------------------------------- |
| `diplodoc-helper.content.append`     | Добавить в содержание     | Explorer → Diplodoc → Добавить в содержание          |

Условие появления (`when`): `resourceScheme == file`. Команда доступна и на файлах, и на папках.

### CLI

CLI-команды нет. Модуль — только VS Code.

### Сборочный пайплайн

В `docs-build.js` не участвует. Действие интерактивное.

## Юнит-тесты

{% include [unit tests](./unittests.md) %}

{% include [unit tests](../../_includes/unittests.legend.md) %}

## Связи

С [`section.convert.toSection`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%9A%D0%BE%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B0%D1%86%D0%B8%D1%8F%D0%92%D1%80%D0%B0%D0%B7%D0%B4%D0%B5%D0%BB/index.md) — модуль добавляет папки и файлы в `toc.yaml`, а `section.convert.toSection` затем конвертирует `.md` в полноценные разделы.

С [`section.Create`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%A1%D0%BE%D0%B7%D0%B4%D0%B0%D0%BD%D0%B8%D0%B5%D1%81%D0%B5%D0%BA%D1%86%D0%B8%D0%B8/index.md) — общий `yaml.base.js` (`TocYamlEnsureExists`, `TocYamlAddItem`, `FolderIndexYamlCreate`, `FolderIndexMdCreate`).

{% cut "Диаграмма связей" %}

```mermaid
flowchart TB
    subgraph cmd[content.append]
        UX["ux_append_content"]
    end
    subgraph core[append.js]
        RUN["run"]
        FH["handleFile"]
        FD["handleFolder"]
        REC["ensureFolderTocRecursive"]
    end
    subgraph yamlbase[yaml.base.js]
        YB["TocYaml* / FolderIndex*"]
    end
    subgraph sibling[Соседи по семейству]
        CS["section.convert.toSection"]
        CR["section.Create"]
    end
    subgraph fs[Артефакты]
        T["toc.yaml"]
        I["index.yaml / index.md"]
    end
    UX --> RUN
    RUN --> FH
    RUN --> FD
    FD --> REC
    FH --> YB
    FD --> YB
    REC --> YB
    YB --> T
    YB --> I
    UX -.общая инфраструктура.-> CS
    UX -.общая инфраструктура.-> CR
```

{% endcut %}