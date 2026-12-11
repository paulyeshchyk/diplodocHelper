---
title: 1.2.1.3. Связи
sectionType: Page
pureTitle: 1.2.1.3. Связи
sectionIndex: ""
---

Модуль зависит от данных, которые собирает `collectCatalog` (модуль `docs-registry/collect-catalog`). Он также опирается на структуру `dimensions.yaml` (справочник слоёв, семейств и акторов) и `fields.yaml`.

С клиентской стороны модуль не имеет внешних зависимостей (используется Vanilla JS и CSS Grid), что обеспечивает мгновенную загрузку и отсутствие конфликтов с React-рантаймом Diplodoc.

<figure>

![DiagramLinks](./images/DiagramLinks.png)

<figcaption class="imageDescription" id="fig-diagramlinks">Рисунок 6. Диаграмма связей</figcaption>

</figure>

