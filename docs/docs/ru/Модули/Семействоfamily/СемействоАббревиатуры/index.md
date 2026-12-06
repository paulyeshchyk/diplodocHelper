---
title: Семейство. Аббревиатуры
sectionType: Page
pureTitle: Семейство. Аббревиатуры
sectionIndex: ""
---


### Аббревиатуры (`abbr`) {#fam-abbrs}

Пара «генератор → клиент». `abbrs` (pre) собирает словарь и генерирует указатель, `abbrs.injector` (post) обогащает <code>&#60;abbr&#62;</code> тултипами, `abbrs.client` (client) оживляет разметку в браузере. **`abbrs` без `abbrs.client`** — работает (страница-указатель есть), но тултипы не показываются.

```mermaid
flowchart LR
  a["abbrs<br/>(pre + post)"]
  ac["abbrs.client<br/>(client-runtime)"]
  a <-->|"пара"| ac
```

### Модули

{% include [modules](./modules.md) %}

{% include [legend](./page-legend.md) %}
