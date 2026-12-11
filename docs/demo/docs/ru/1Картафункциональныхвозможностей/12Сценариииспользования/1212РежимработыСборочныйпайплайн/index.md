---
title: 1.2.1.2. Режим работы - Сборочный пайплайн
sectionType: Page
pureTitle: 1.2.1.2. Режим работы - Сборочный пайплайн
sectionIndex: ""
---

В `docs-build.js`:

```js
// В фазе pre (после сборки каталога):
cli('emitFeatureMap', '--lang=ru', '--out=./docs/ru/Модули/FM/feature-map.md'),

// В фазе post (после работы Diplodoc):
cli('featureMapInject', '--buildDir', './build'),
```
