---
title: 1.2.1.6. Пример - MES-проект
sectionType: Page
pureTitle: 1.2.1.6. Пример - MES-проект
sectionIndex: ""
---

### Структура

```
docs/
├── _registry/
│   ├── dimension.yaml                 ← dimensions
│   ├── layout.json                    ← modules config
│   ├── fields.yaml                    ← frontmatter -> catalog
│   └── feature-map.config.json        ← render config
└── ru/
    ├── Раздел1.Управление…/
    │   ├── index.md                   ← Chapter
    │   └── Глава1.…/
    │       ├── index.md               ← Chapter
    │       └── 11Созданиезаказа/
    │           └── index.md           ← Page (-> модуль в FM)
    └── Дополнительнаяинформация/      ← в skipDirs
        ├── ГОСТы/
        └── Терминыиопределения/
```

### 4.2. Frontmatter статьи

```yaml
---
title: 1.1. Создание заказа
sectionType: Page
pureTitle: 1.1. Создание заказа
sectionIndex: "1.1"

module: orders
content_type: flow
status: done
# audience и section — из пути (АРМ, РазделN)
---
```

### 4.3. Прогон

```bash
# 1. Сбор каталога (с path-extractors)
node ./plugins/diplodoc-helper-cli.js catalog --lang=ru

# 2. Feature-map
node ./plugins/diplodoc-helper-cli.js emitFeatureMap --lang=ru

# 3. Сборка (Diplodoc)
npx @diplodoc/cli -i ./docs -o ./build

# 4. Инжект CSS+JS
node ./plugins/diplodoc-helper-cli.js featureMapInject --buildDir=./build

# 5. Открыть
# ./build/ru/_index/feature-map/map.html
```

**Ожидаемо:**

- сетка `audience × section` — 8 строк (АРМ) × 8 колонок (Раздел);
- strip «Тип контента» — 5 кнопок + «Без типа» (`__empty__`);
- strip «Статус» — 4 кнопки + «Без статуса»;
- карточки в ячейках — статьи, у которых `audience` ∩ `section` совпадают;
- клик по карточке -> статья по `/{docsRootRel}/{dir}/index.html`.
