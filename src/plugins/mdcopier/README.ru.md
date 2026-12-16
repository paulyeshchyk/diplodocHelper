---
title: Модуль. MD Copier (копирование внешних Markdown)
sectionType: Page
pureTitle: MD Copier
context: mdcopier, pre-processing, docs-pipeline, toc, yfm-include
capability: kontent-i-struktura
family: fam-content
layer: pre-processing
ID_Type: 1
Идентификатор: 'mdcopier'
designation: 'Копирует внешние MD (и YFM include) в дерево docs и вливает записи в toc.yaml Registry'
folder: 'plugins/mdcopier/'
entrypoint: 'run(opts) (mdcopier.js)'
role: 'Контент / структура'
version: '1.0.0'
---

{% include [legend](./page-legend.md) %}

Модуль `mdcopier` переносит Markdown-файлы, лежащие **вне** зоны видимости
Diplodoc/YFM-проекта, внутрь `docs/<lang>/…`, сохраняет связанные
`{% include %}` и при необходимости дополняет `toc.yaml`.

---

## Что это

**Проблема:** Diplodoc при сборке не читает контент из папок за пределами
дерева документации. Указывать в `toc.yaml` относительные пути «наружу»
бессмысленно — файлы не попадут в build.

**Решение:** в фазе `pre` скопировать нужные `.md` (и их YFM-include) в
целевые пути внутри docs и зарегистрировать их в оглавлении Registry.

Типичный приёмник: `docs/ru/Модули/Registry/ModuleNN/index.md`.

---

## Зачем (без модуля vs с модулем)

| Задача | Без `mdcopier` | С `mdcopier` |
| ------ | -------------- | ------------ |
| Взять README плагина из `src/plugins/…` в docs | Вручную копировать файл при каждом изменении | Один `source` / `destination` в YAML |
| Подтянуть `{% include %}` рядом с README | Вручную найти и скопировать все include, сохранить относительные пути | Рекурсивное зеркальное копирование |
| Зарегистрировать страницу в Registry toc | Править огромный `toc.yaml` руками, не забыть `include.mode: link` | Merge по `href`: append, если записи ещё нет |
| Не сломать чужие правки в toc | Риск дублей и затирания `name` | Поиск по href (case-insensitive), `updateName: false` по умолчанию |
| Повторяемый CI/pipeline | Скрипты ad-hoc, разные у людей | Модуль `pre`, тот же `plugins.config` |

Итог: техпис описывает **что** копировать один раз в конфиге; pipeline
сам материализует файлы и аккуратно обновляет оглавление.

---

## Назначение

- Материализовать внешние MD внутрь docs до запуска Diplodoc.
- Скопировать локальные YFM-include **без правки** текста include в MD.
- Создать или дополнить `toc.yaml` (и при желании `ModuleNN/toc.yaml`).
- Предупреждать в лог, если source или include не найдены (не валить весь pipeline без необходимости).

**Когда использовать:** документация модуля/плагина живёт рядом с кодом
(`src/plugins/…/README.md`), а в YFM нужна страница в Registry или другом
разделе docs.

**Когда не использовать:** файл уже лежит в docs и стабильно ведётся
только там — копирование создаст второй источник правды.

---

## Как это работает

```mermaid
flowchart TB
    subgraph cfg[Конфигурация]
        PC["plugins.config.yaml<br/>module: mdcopier"]
        MC["config/mdcopier.config.yaml<br/>groups / toc"]
    end
    subgraph pre[Pre-processing]
        LOAD["loadConfig + resolveBaseDir"]
        RES["resolve source → abs"]
        COPY["copy MD + YFM includes"]
        TOC["merge / create toc.yaml"]
    end
    subgraph tree[Дерево docs]
        DEST["docs/…/Registry/ModuleNN/index.md"]
        INC["зеркальные include"]
        RTOC["Registry/toc.yaml"]
        MTOC["ModuleNN/toc.yaml"]
    end
    subgraph build[Сборка]
        DIP["Diplodoc / YFM build"]
    end

    PC --> LOAD
    MC --> LOAD
    LOAD --> RES
    RES --> COPY
    COPY --> DEST
    COPY --> INC
    COPY --> TOC
    TOC --> RTOC
    TOC --> MTOC
    DEST --> DIP
    RTOC --> DIP
```

1. **Конфиг.** `mdcopier.config.yaml` (часто `docs/config/…`). Пути
   `source` / `destination` / `toc.path` считаются от **baseDir**:
   родитель папки `config/`, если конфиг лежит в `…/config/`
   (то есть от каталога с `plugins.config.yaml`), либо явный `baseDir`.
2. **Resolve.** Для каждого item: source → абсолютный путь; нет файла →
   `warn`, item пропускается.
3. **Copy.** Запись destination; разбор YFM `{% include %}`; include
   копируются с тем же относительным путём относительно destination.
4. **Toc.** `href` от каталога `toc.path` до destination; `name` из
   `item.title` → frontmatter (`pureTitle`, `title`, …) → sanitize
   basename; merge в существующий toc без дублей по href.

---

## Конфигурация

### Пример `mdcopier.config.yaml`

```yaml
wipeDestination: false

toc:
  path: docs/ru/Модули/Registry/toc.yaml
  title: Registry
  titleFields: [pureTitle, title]
  writeModuleToc: true
  updateName: false

groups:
  - title: Feature Map
    items:
      - source: ../src/plugins/docs-registry/emit-feature-map/README.md
        destination: docs/ru/Модули/Registry/Module17/index.md
        # title: Feature Map (Карта модулей)  # опционально
```

| Поле | Смысл |
| ---- | ----- |
| `baseDir` | Корень relative-путей; default — родитель `config/` |
| `wipeDestination` | Удалить parent-папки destination **перед** копированием (не трогает родительский toc) |
| `toc.path` | Registry (или иной) `toc.yaml` для merge/create |
| `toc.titleFields` | Приоритет полей frontmatter для `name` |
| `toc.writeModuleToc` | Писать `ModuleNN/toc.yaml` + `include.mode: link` |
| `toc.updateName` | Обновлять `name` у уже существующего href (default: false) |
| `groups[].items[].source` | Relative path или `{ relativePath }` |
| `groups[].items[].destination` | Куда положить копию (от baseDir) |
| `groups[].items[].title` | Явный `name` в toc |

### Подключение в pipeline

```yaml
# plugins.config.yaml — stages.pre
- module: mdcopier
  # options:
  #   config: ./config/mdcopier.config.yaml
```

`defaultOrder: 10` — раньше генераторов, которым нужны уже лежащие в docs
копии.

---

## CLI

Модуль — обычный `ModuleDef` фазы `pre`. Запуск через CLI pipeline /
diplodoc-helper-cli (имя модуля `mdcopier`):

```bash
# В составе pre-пайплайна (предпочтительно)
node ./plugins/diplodoc-helper-cli.js run --stage=pre
# или ваш scripts/build-pipeline / docs-build, где в pre есть mdcopier

# Точечно, если runner поддерживает один модуль:
node ./plugins/diplodoc-helper-cli.js mdcopier \
  --config=./docs/config/mdcopier.config.yaml

# Проверка без записи на диск
node ./plugins/diplodoc-helper-cli.js mdcopier \
  --config=./docs/config/mdcopier.config.yaml \
  --dryRun
```

| Аргумент / option | Обязателен | По умолчанию | Описание |
| ----------------- | ---------- | ------------ | -------- |
| `--config` | нет | поиск `mdcopier.config.yaml` / `config/mdcopier.config.yaml` | Путь к YAML |
| `dryRun` (common) | нет | `false` | Только логи, без copy/toc write |

Логгер: префикс `[mdcopier]`. Missing source/include → `warn`.

---

## Includes (YFM)

Поддерживаемые формы:

```markdown
{% include [подпись](./parts/note.md) %}
{% include "./parts/note.md" %}
{% include './parts/note.md' %}
{% include ../shared/x.md %}
```

- Пути **http(s)** и прочие URI пропускаются с предупреждением.
- Текст include в MD **не переписывается** — меняется только наличие
  файлов на диске в зеркальной раскладке.
- Рекурсия с защитой от циклов (`visited`).

---

## Toc: формат записи

После успешного копирования в родительский toc добавляется (если href ещё
нет), например:

```yaml
title: Registry
href: index.yaml
items:
  # … существующие …
  - name: Feature Map
    href: Module17/index.md
    include:
      path: Module17/toc.yaml
      mode: link
```

И `Module17/toc.yaml`:

```yaml
title: Feature Map
href: index.md
```

`name` берётся из frontmatter копируемого файла, например:

```yaml
---
title: Модуль. Feature Map (Карта модулей)
sectionType: Page
pureTitle: Feature Map
---
```

при `titleFields: [pureTitle, title]` → **Feature Map**.

---

## Состав модуля

```mermaid
flowchart LR
    subgraph mdcopier[src/plugins/mdcopier]
        MOD["mdcopier.module.ts<br/>ModuleDef"]
        RUN["mdcopier.js<br/>оркестратор"]
        CFG["mdcopier.config.js<br/>load / baseDir"]
        CPY["mdcopier.copy.js<br/>copy + include"]
        TOC["mdcopier.toc.js<br/>merge toc"]
        TYP["mdcopier.types.ts"]
    end
    YAML["mdcopier.config.yaml"]
    MOD --> RUN
    RUN --> CFG
    RUN --> CPY
    RUN --> TOC
    CFG --> YAML
```

| Файл | Ответственность |
| ---- | --------------- |
| `mdcopier.module.ts` | Метаданные CLI: `pre`, order `10`, `--config` |
| `mdcopier.js` | `run(opts)`: resolve → copy → toc |
| `mdcopier.config.js` | Поиск конфига, `resolveBaseDir`, normalize items |
| `mdcopier.copy.js` | Copy, extract YFM include, wipeDestination |
| `mdcopier.toc.js` | Frontmatter name, merge toc, module toc |
| `mdcopier.types.ts` | Контракты конфига и результата |

---

## Жизненный цикл одного item

```mermaid
sequenceDiagram
    participant C as Config
    participant R as run()
    participant K as copyItems
    participant T as writeToc
    participant FS as Filesystem

    C->>R: groups[].items[]
    R->>R: resolveSourcePath(baseDir)
    alt source missing
        R-->>R: warn, skip
    else ok
        R->>K: sourceAbs, destinationAbs
        K->>FS: copyFile MD
        K->>K: extractYfmIncludePaths
        loop each include
            K->>FS: mirror copy / recurse
        end
        R->>T: resolved[]
        T->>FS: read existing toc?
        alt href exists
            T-->>T: skip or updateName
        else
            T->>FS: append item + module toc
        end
    end
```

---

## Ограничения

1. **Два источника правды.** После копирования правки только в docs
   разойдутся с `src/…`, пока не перезапустите `mdcopier`.
2. **`uri:` / `file://` в source** — пока не поддерживаются (warn).
3. **Только YFM include** в текущей версии; другие директивы не
   разбираются.
4. **`groups[].title`** не становится секцией toc — список плоский, как в
   Registry.
5. **Регистр папок.** Сравнение href без учёта регистра; на диске путь
   такой, как в `destination` (Windows vs Linux — следите за `Module17`).
6. **`wipeDestination: true`** удаляет parent destination item — не
   включайте вслепую на общих каталогах.

---

## Troubleshooting

| Симптом | Что проверить |
| ------- | ------------- |
| Destination под `…/config/docs/…` | baseDir: конфиг должен быть в `…/config/`, либо задайте `baseDir: ..` |
| Source not found | Путь от **baseDir** (`docs/`), не от `config/` (`../src/…`, не `../../src/…`) |
| Include не скопировался | Синтаксис YFM; относительный путь от исходного MD; смотрите warn |
| Дубль в toc | Повторный href с другим регистром/слэшами — normalize должен схлопнуть; пришлите фрагмент toc |
| name = странный basename | Нет frontmatter / нет `title` в item; задайте `titleFields` или `item.title` |
| toc не создаётся | Пустой `toc.path` или dryRun |

---

## Ссылки

- Конфиг: `docs/config/mdcopier.config.yaml` (или `--config`)
- Pipeline: `plugins.config.yaml` → `stages.pre` → `mdcopier`
- Соседние модули Registry: `docs-registry/*`, страницы в
  `docs/ru/Модули/Registry/`
