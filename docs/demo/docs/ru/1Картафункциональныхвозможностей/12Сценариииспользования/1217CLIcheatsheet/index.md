---
title: 1.2.1.7. CLI cheatsheet
sectionType: Page
pureTitle: 1.2.1.7. CLI cheatsheet
sectionIndex: ""
---

```bash
# === Полный pipeline ===
node ./plugins/diplodoc-helper-cli.js catalog --lang=ru
node ./plugins/diplodoc-helper-cli.js pageLegend --lang=ru --rewrite --with-include
node ./plugins/diplodoc-helper-cli.js renderModules --lang=ru --rewrite --with-include
node ./plugins/diplodoc-helper-cli.js emitModulesTable --lang=ru --anchor=naznachenie
node ./plugins/diplodoc-helper-cli.js emitFeatureMap --lang=ru
npx @diplodoc/cli -i ./docs -o ./build
node ./plugins/diplodoc-helper-cli.js featureMapInject --buildDir=./build

# === Точечно ===

# catalog с override путей
node ./plugins/diplodoc-helper-cli.js catalog --lang=ru \
    --docs-project-root=<path>

# Только feature-map
node ./plugins/diplodoc-helper-cli.js emitFeatureMap --lang=ru \
    --catalog=./docs/_generated/catalog.ru.json \
    --config=./docs/_registry/feature-map.config.json \
    --out=./docs/ru/_index/feature-map/map.md

# С --docs-root / --generated-dir (точечно)
node ./plugins/diplodoc-helper-cli.js emitFeatureMap --lang=ru \
    --docs-root=./docs/ru \
    --generated-dir=./docs/_generated
```
