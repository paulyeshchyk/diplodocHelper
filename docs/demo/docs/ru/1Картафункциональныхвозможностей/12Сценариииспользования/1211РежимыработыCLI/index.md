---
title: 1.2.1.1. Режимы работы - CLI
sectionType: Page
pureTitle: 1.2.1.1. Режимы работы - CLI
sectionIndex: ""
---

Модуль вызывается в два этапа:

```bash
# 1. Генерация Markdown (Pre)
node ./plugins/diplodoc-helper-cli.js emitFeatureMap --lang=ru --out=./docs/ru/Модули/FM/feature-map.md

# 2. Инъекция CSS/JS в готовый HTML (Post)
node ./plugins/diplodoc-helper-cli.js featureMapInject --buildDir ./build
```

| Аргумент     | Обязателен      | По умолчанию                            | Описание               |
| ------------ | --------------- | --------------------------------------- | ---------------------- |
| `--lang`     | нет             | `ru`                                    | Язык документации      |
| `--catalog`  | нет             | `<docs>/_generated/catalog.<lang>.json` | Путь к JSON            |
| `--out`      | нет             | `<docs>/ru/Модули/FM/feature-map.md`    | Куда писать `.md`      |
| `--buildDir` | да (для inject) | `./build`                               | Папка собранного сайта |

VS Code-команды **нет**. Карта является частью автоматической сборки документации.
