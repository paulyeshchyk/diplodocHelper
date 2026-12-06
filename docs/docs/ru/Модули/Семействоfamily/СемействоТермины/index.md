---
title: Семейство. Термины
sectionType: Page
pureTitle: Семейство. Термины
sectionIndex: ""
---


### 3. Термины (`term`) {#fam-terms}

Точное зеркало `abbr`: та же структура, другой словарь (`terms.yaml` вместо `abbreviations.yaml`). <code>&#60;abbr class=&#34;term&#34;&#62;</code> — маркер, по которому модули отличают «свой» тег.

```mermaid
flowchart LR
  t["terms<br/>(pre + post)"]
  tc["terms.client<br/>(client-runtime)"]
  t <-->|"пара"| tc
```

### Модули

{% include [modules](./modules.md) %}

{% include [legend](./page-legend.md) %}
