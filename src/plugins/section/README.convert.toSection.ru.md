---
title: Модуль. Конвертация в раздел
sectionType: Page
pureTitle: Конвертация в раздел
context: section, convert, toSection, toc, yaml, markdown, vscode-ui, pre-processing
---

|               |                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID            | [1.1-XXX](../../%D0%A1%D0%BE%D0%B3%D0%BB%D0%B0%D1%88%D0%B5%D0%BD%D0%B8%D1%8F/index.md#identifikaciya-modulej)                                                      |
| Идентификатор | `section.convert.toSection`                                                                                                                                        |
| Наименование  | Конвертация в раздел                                                                                                                                               |
| Слой          | [vscode-ui](../%D0%A1%D0%BB%D0%BE%D0%B8layer/VsCodeUi/index.md#naznachenie) / [pre-processing](../%D0%A1%D0%BB%D0%BE%D0%B8layer/PreProcessing/index.md#naznachenie) |
| Расположение  | `src/commands/diplodoc-section.convert.toSection.js`                                                                                                               |
| Точка входа   | `ux_section_convert_toSection(uri)`                                                                                                                                |
| Версия        | `1.55.0`                                                                                                                                                           |
| Назначение    | Конвертирует `.md`-файл (или все `.md` в папке, рекурсивно) в раздел Diplodoc: папка с `index.md`, `index.yaml`, `toc.yaml`; обновляет родительский `toc.yaml`      |

{: .page-legend }

## Назначение

`section.convert.toSection` — «one-click» превращение обычного `.md`-файла в полноценный раздел Diplodoc. После того как пользователь добавил папки в содержание через [`content.append`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%94%D0%BE%D0%B1%D0%B0%D0%B2%D0%BB%D0%B5%D0%BD%D0%B8%D0%B5%D0%92%D1%81%D0%BE%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D0%BD%D0%B8%D0%B5/index.md), в `toc.yaml` появляются ссылки на отдельные `.md`-файлы. Модуль даёт пользователю возможность для каждого такого файла выполнить конверсию: создать папку раздела, перенести содержимое файла в `index.md`, сгенерировать `index.yaml` и `toc.yaml`, обновить запись в родительском `toc.yaml`.

**Конверсия `deepseek.integration-exchange-architecture report.md`:**

До:
```
parent/
  toc.yaml           ← items: {name: ..., href: "deepseek.integration-exchange-architecture report.md"}
  deepseek.integration-exchange-architecture report.md
```

После:
```
parent/
  toc.yaml           ← items: {name: ..., href: "deepseekintegrationexchangearchitecturereport/index.md", include: ...}
  deepseekintegrationexchangearchitecturereport/
    index.md         ← ---\ntitle: deepseek.integration-exchange-architecture report.md\npureTitle: ...\nsectionType: Page\n---\n<контент>
    index.yaml       ← title: deepseek.integration-exchange-architecture report.md\nhref: index.html
    toc.yaml         ← title: ...\nhref: index.yaml
```

Имя папки: только `[a-zA-Z0-9]` из имени файла (без расширения), длина ≤ 200; пустое → `section`. `title`/`pureTitle` в `index.md`, `title` в `index.yaml`/`toc.yaml` — **сырое** имя файла (с `.md`). `sectionType` — `Page`.

## Применение

**Когда использовать:** пользователь уже добавил папки в содержание (через `content.append`), и теперь хочет превратить `.md`-файлы в полноценные разделы — по одному или все сразу.

**Когда НЕ использовать:** файл ещё не в `toc.yaml` (сначала `content.append`); файл не `.md`; нужно массово конвертировать десятки несвязанных папок (лучше — скрипт).

**Типичный сценарий:** в Explorer ПКМ на папке `adr/` → **Diplodoc → Конвертировать в раздел** → все три `.md` внутри превращаются в подпапки-разделы, `adr/toc.yaml` обновляется, оригиналы удаляются.

## Как это работает

```mermaid
flowchart TB
    CMD["ux_section_convert_toSection(uri)"] --> DETECT["run: file / folder?"]
    DETECT -->|file| ONE["convertFileToSection"]
    DETECT -->|folder| REC["convertFolderRecursive"]
    ONE --> TOC_LOOKUP["findTocEntry(parentDir, filename)"]
    TOC_LOOKUP --> SAN["sanitizeFolderName(filename)"]
    SAN --> MK["mkdir + index.md + index.yaml + toc.yaml"]
    MK --> RM["unlink(original)"]
    RM --> UPD["updateTocEntry"]
    REC --> ONE
    REC --> REC
```

### Фаза 1. Валидация

`fsPath` из `uri`/`fsPath`. Проверка существования; маршрутизация file/folder.

### Фаза 2. `convertFileToSection`

- `sanitizeFolderName(filename)` — только `[a-zA-Z0-9]` из basename без расширения; пустое → `section`.
- Папка раздела уже существует? → `warn` и пропуск (файл не трогаем).
- `findTocEntry(parentDir, filename)` — ищем запись с `href == filename` в `parentDir/toc.yaml`. Не нашли — `warn` и пропуск (чтобы не удалить файл без ссылки).
- `dryRun` → `info` и выход.
- Читаем оригинал, `parseFrontMatter` (через `js-yaml`).
- Формируем новый frontmatter: `...existing, title: filename, pureTitle: filename, sectionType: Page`.
- `mkdirSync(folderPath)`, пишем `index.md`, `index.yaml` (`{title, href: index.html}`), `toc.yaml` (`{title, href: index.yaml}`).
- `unlinkSync(original)`.

### Фаза 3. `updateTocEntry`

В родительском `toc.yaml` entry с `href == filename` переписывается:
```yaml
- name: <original name>
  href: <folderName>/index.md
  include:
    path: <folderName>/toc.yaml
    mode: link
```
Запись через `TocYamlWrite` — порядок ключей и навигация (`navigation`, `href: index.yaml`) сохраняются.

### Фаза 4. `convertFolderRecursive`

- Сначала `.md`-файлы текущей папки (кроме `index.md`, по алфавиту) → `convertFileToSection` + `updateTocEntry`.
- Потом рекурсия по подпапкам (кроме `.hidden` и `_assets`, по алфавиту).
- Новые папки-разделы в обход не попадают — они появились уже после `readdirSync`.

### Файлы модуля

| Файл                                                       | Ответственность                                                |
| ---------------------------------------------------------- | -------------------------------------------------------------- |
| `src/commands/diplodoc-section.convert.toSection.js`       | `ux_section_convert_toSection` — оркестратор                   |
| `src/plugins/section/section.convert.toSection.module.ts`  | `ModuleDef` (`sectionConvertToSectionModule`)                  |
| `src/plugins/section/section.convert.toSection.js`         | `run`, `convertFileToSection`, `convertFolderRecursive`, ...   |
| `src/plugins/utils/yaml.base.js`                           | `TocYamlParse`, `TocYamlWrite`                                 |

## Режимы работы

### VS Code

| Команда                                        | Заголовок                 | Где появляется                                 |
| ---------------------------------------------- | ------------------------- | ---------------------------------------------- |
| `diplodoc-helper.section.convert.toSection`    | Конвертировать в раздел   | Explorer → Diplodoc → Конвертировать в раздел  |

### CLI

CLI-команды нет.

### Сборочный пайплайн

В `docs-build.js` не участвует.

## Юнит-тесты

{% include [unit tests](./unittests.md) %}

{% include [unit tests](../../_includes/unittests.legend.md) %}

## Связи

С [`content.append`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%94%D0%BE%D0%B1%D0%B0%D0%B2%D0%BB%D0%B5%D0%BD%D0%B8%D0%B5%D0%92%D1%81%D0%BE%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D0%BD%D0%B8%D0%B5/index.md) — сначала `content.append` добавляет папки/файлы в `toc.yaml`, потом `section.convert.toSection` превращает `.md` в разделы.

С [`section.Create`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%A1%D0%BE%D0%B7%D0%B4%D0%B0%D0%BD%D0%B8%D0%B5%D1%81%D0%B5%D0%BA%D1%86%D0%B8%D0%B8/index.md) — общая структура раздела (`index.md`/`index.yaml`/`toc.yaml`), но `section.Create` создаёт пустой раздел, а `section.convert.toSection` — из существующего `.md`.

С [`section.Rename`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%9F%D0%B5%D1%80%D0%B5%D0%B8%D0%BC%D0%B5%D0%BD%D0%BE%D0%B2%D0%B0%D0%BD%D0%B8%D0%B5%D1%81%D0%B5%D0%BA%D1%86%D0%B8%D0%B8/index.md) — работает с уже созданными разделами (`DiplodocSectionRefresh`, `DiplodocSectionPatch`).

{% cut "Диаграмма связей" %}

```mermaid
flowchart TB
    subgraph cmd[section.convert.toSection]
        UX["ux_section_convert_toSection"]
        RUN["run"]
        CF["convertFileToSection"]
        CR["convertFolderRecursive"]
        UPD["updateTocEntry"]
    end
    subgraph base[yaml.base.js]
        YB["TocYamlParse / TocYamlWrite"]
    end
    subgraph sibling[Соседи по семейству]
        CA["content.append"]
        CS["section.Create"]
        CRn["section.Rename"]
    end
    UX --> RUN
    RUN --> CF
    RUN --> CR
    CR --> CF
    CF --> UPD
    UPD --> YB
    UX -.сначала.-> CA
    UX -.общая структура.-> CS
    UX -.общая работа с toc.-> CRn
```

{% endcut %}