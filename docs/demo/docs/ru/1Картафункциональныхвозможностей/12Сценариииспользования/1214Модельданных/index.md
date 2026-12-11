---
title: 1.2.1.4. Модель данных
sectionType: Page
pureTitle: 1.2.1.4. Модель данных
sectionIndex: ""
---

### Frontmatter в статьях

Каждая статья (модуль / глава / буклет / продукт) — папка с `index.md`.
Frontmatter содержит измерения и сервисные поля:

```yaml
---
title: 1.1. Создание заказа
sectionType: Page
pureTitle: 1.1. Создание заказа
sectionIndex: "1.1"

# измерения — заполняет техпис
module: orders
content_type: flow
audience: [manager]
status: done

# service — деривится
# ident         ← pureTitle (через _fields.yaml.frontmatterKey)
# designation   ← title (через _fields.yaml.frontmatterKey)
---

```

**Правила:**

- имя поля-измерения -> `dimensions.<name>.items.<slug>`;
- multi-измерение — YAML-список;
- `ident` (текст карточки) и `designation` (tooltip) **деривятся** из
  `pureTitle` / `title` через `_fields.yaml.frontmatterKey`;
- `sectionType` пишет `diplodoc-helper` (Chapter / Part / Section / Page);
- `section` может быть **path-based** (см. §3.3) — техпис не пишет.
