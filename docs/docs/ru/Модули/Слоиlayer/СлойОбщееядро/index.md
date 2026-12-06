---
title: Слой. Общее ядро
sectionType: Page
context: 'layer, shared-core'
pureTitle: Слой. Общее ядро
---


|               |                                                                             |
| ------------- | --------------------------------------------------------------------------- |
| Идентификатор | `shared-core`                                                               |
| designation   | Общие утилиты, модели, парсеры                                              |
| Время работы  | Вызывается из всех остальных слоёв                                          |
| Состав        | `src/plugins/utils/*`, `src/plugins/model/*`, `src/plugins/shared/parser/*` |

{: .page-legend }

## Назначение

Слой `shared-core` — «кирпичи», из которых собраны остальные слои. Собственной точки входа у него нет: он не запускается сам по себе, а импортируется модулями `pre-processing`, `post-processing`, `vscode-ui` и `cli`. Если в `shared-core` появляется код, знающий про конкретный модуль (breadcrumb, gosts) — это ошибка слоя, её надо лечить.

## Когда включается

- **Всегда**, когда что-то работает. Каждый модуль так или иначе опирается на `shared-core`.

## Состав

{% include [modules](./modules.md) %}

{% include [legend](./page-legend.md) %}
