---
title: 1.1.1. Установка Node.js
sectionType: Page
pureTitle: 1.1.1. Установка Node.js
sectionIndex: ""
---

## Зачем нужен Node.js

Node.js — среда выполнения JavaScript. Она требуется для:

- работы CLI `@diplodoc/cli` (сборка и предпросмотр документации);
- запуска плагинов **DiplodocHelper** (Node.js-скрипты).

## Требования

- Node.js **LTS** (рекомендуется 20.x);
- npm (идёт в комплекте с Node.js).

## Установка

### Windows

1. Скачай установщик LTS с [nodejs.org](https://nodejs.org/).
2. Запусти `.msi` и следуй мастеру (галочку «Add to PATH» оставь включённой).
3. Перезапусти терминал.

### macOS

```bash
brew install node@20
brew link --overwrite node@20
```

Либо скачай `.pkg` с [nodejs.org](https://nodejs.org/).

### Linux (Ubuntu / Debian)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### Через nvm (рекомендуется для разработки)

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
# перезапусти терминал
nvm install --lts
nvm use --lts
nvm alias default lts/*
```

## Проверка

```bash
node --version
npm --version
```

Ожидаемый вывод (пример):

```
v20.11.0
10.2.4
```

## Возможные проблемы

| Проблема                  | Решение                                                                         |
| ------------------------- | ------------------------------------------------------------------------------- |
| `node: command not found` | Node не в `PATH`. Перезапусти терминал / переустанови с галочкой «Add to PATH». |
| Старая версия npm         | `npm install -g npm@latest`                                                     |
| Конфликт версий           | Используй `nvm` для управления версиями.                                        |

<!-- TODO: при необходимости вставь скриншоты установщика -->