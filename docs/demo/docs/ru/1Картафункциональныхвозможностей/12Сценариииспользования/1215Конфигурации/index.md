---
title: 1.2.1.5. Конфигурации
sectionType: Page
pureTitle: 1.2.1.5. Конфигурации
sectionIndex: ""
---

{% list tabs %}

- catalog.<lang>.json

    Снимок всех статей и измерений, генерируется `collect-catalog`:

    [Листинги](../../%D0%9B%D0%B8%D1%81%D1%82%D0%B8%D0%BD%D0%B3%D0%B8/index.md#listing-catalogrujson)

- dimensions.yaml

    Справочник измерений. Приоритет: `<lang>.yaml` (MES style,
    мультиязычный) -> `dimensions.yaml` (shared, diplodoc-helper style).

    **`dir` опционален:** если задан, на заголовке строки/колонки будет
    кнопка «->» (переход на страницу-указатель). Если не задан — только
    кнопка-фильтр.

    [Листинги](../../%D0%9B%D0%B8%D1%81%D1%82%D0%B8%D0%BD%D0%B3%D0%B8/index.md#listing-dimensionsyaml)

- `layout.json` — «что считать модулем»

    | Поле                 | `null` / default           | Значение                                             |
    | -------------------- | -------------------------- | ---------------------------------------------------- |
    | `modulesFolder`      | walk от `<docsDir>/<lang>` | walk от `<docsDir>/<lang>/<modulesFolder>`           |
    | `modulePrefix`       | walk all                   | фильтр по префиксу (`'Модуль'` для diplodoc-helper)  |
    | `moduleIndexFile`    | `'index.md'`               | любое                                                |
    | `moduleSectionTypes` | фильтр не применяется      | только эти `sectionType`                             |
    | `outFolder`          | `'Реестр'`                 | папка для `modules.md`                               |
    | `skipDirs`           | `[]`                       | доп. папки, не считающиеся модулями                  |
    | `strictDimensions`   | `true`                     | `throw` при unknown slug / `warning` + auto-register |
    | `includeEmpty`       | `false`                    | `true` / `string[]` — включать `__empty__`           |
    | `emptyLabel`         | `'Без значения'`           | `string` / `object` (per-dim)                        |

    **Примеры:**

    - diplodoc-helper: без `layout.json` — дефолт (`Модули/Модуль*/Реестр`, strict, без empty);
    - MES: `modulesFolder: null, modulePrefix: null, moduleSectionTypes: ["Chapter","Page"], strictDimensions: false, includeEmpty: true`.

    [Листинги](../../%D0%9B%D0%B8%D1%81%D1%82%D0%B8%D0%BD%D0%B3%D0%B8/index.md#listing-layoutjson)


- `_fields.yaml` — маппинг полей

    | Поле                           | Что                                                      |
    | ------------------------------ | -------------------------------------------------------- |
    | `kind`                         | `'multi'` (массив) / `'scalar'`                          |
    | `dimension`                    | имя измерения (`dimensions.<name>`)                      |
    | `dimField`                     | имя поля в `CatalogModule` (`content_types`, `sections`) |
    | `frontmatterKey`               | ключ в frontmatter (default — `key`)                     |
    | `format`                       | `plain` / `backtick` / `double`                          |
    | `source`                       | `'frontmatter'` / `'path'` / `'frontmatter-or-path'`     |
    | `path.regex` + `path.template` | `{regex: "Раздел(\\d+)", template: "s$1"}`               |
    | `path.rules[]`                 | `[{regex: "…", slug: "…"}, …]` — словарь                 |

    - `source: path` — извлечение из `dir`

    Техпис **не пишет** `section` и `audience` в frontmatter — они
    извлекаются из пути статьи.

    ```yaml
    # dir = "Раздел1.…/Глава1.…/11Созданиезаказа/АРМ Менеджера/"
    # -> sections: ['s1'], audiences: ['manager']
    ```

    Три режима:
    - `source: 'frontmatter'` (default) — только frontmatter.
    - `source: 'path'` — только regex/rules. Если не матчится — пусто.
    - `source: 'frontmatter-or-path'` — frontmatter приоритетнее, path как fallback.

    [Листинги](../../%D0%9B%D0%B8%D1%81%D1%82%D0%B8%D0%BD%D0%B3%D0%B8/index.md#listing-fieldsyaml)

- `feature-map.config.json` — параметры отрисовки

    **Ключевые поля:**
    - `stripDimensions` — полосы фильтров над сеткой (порядок = порядок в массиве);
    - `rowDimension` / `columnDimension` — оси сетки;
    - `dimToFieldMap` — имя измерения -> имя поля в `CatalogModule`;
    - `chipLabelField` — поле для текста карточки, fallback
    `ident -> pureTitle -> basename(dir)`;
    - `moduleHrefAnchor` — якорь на странице модуля;
    - `outputPathTemplate` — куда писать `map.md`, `{lang}` подставляется.

    **Пример для MES:** `audience × section`, strips `content_type` + `status`.
    **Пример для буклетов:** `form_factor × category`, strips `manufacturer` + `audience`.

    [Листинги](../../%D0%9B%D0%B8%D1%81%D1%82%D0%B8%D0%BD%D0%B3%D0%B8/index.md#listing-featuremapconfig)


{% endlist %}
