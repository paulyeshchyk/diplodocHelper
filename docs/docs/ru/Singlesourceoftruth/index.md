# Принцип «Один источник истины»: настройка процессов

> **Редакция от 29.11.2026.** Документ пересмотрен после технической проверки исходного предложения.
>
> **Цель:** использовать один репозиторий `diplodocHelper` как источник кода для двух способов доставки:
> - VSIX-расширение для техписа (UX-команды в VS Code).
> - npm-пакет с CLI-пайплайном для локальной сборки и Docker.
>
> При этом версии должны быть согласованы, а сборки — воспроизводимы. Обновление не должно происходить за счёт незаметного получения произвольного последнего коммита.

---

## 0. Результат технической проверки

Исходная схема в целом работоспособна, но в ней были смешаны три разных процесса:

1. **Сборка артефактов** — создание npm-пакета и VSIX из исходников.
2. **Фиксация релиза** — присвоение версии и Git-тега одному и тому же коммиту.
3. **Обновление потребителей** — изменение версии зависимости в целевом проекте и обновление его `package-lock.json`.

Изменение репозитория `diplodocHelper` само по себе не обновляет ни локальный проект техписа, ни Docker-образ. Для обновления целевого проекта нужно изменить ссылку на версию зависимости и зафиксировать новую версию в lock-файле. Если это требуется делать автоматически, нужен отдельный механизм: например, CI-задача, открывающая Pull Request с обновлением зависимости.

| Пункт исходного предложения | Результат проверки | Исправление |
|---|---|---|
| `files` определяет содержимое npm-пакета и VSIX | Неверно | `files` относится к npm-пакету, `.vscodeignore` — к VSIX |
| `.npmrc` с PAT обеспечивает доступ к Git-зависимости | Неверно | Git-зависимость скачивается через Git CLI; нужна Git-аутентификация |
| `ARG NPM_TOKEN` с последующим удалением `.npmrc` безопасен | Неверно | Использовать BuildKit secrets или SSH mount |
| `node:24-alpine` готов к установке Git-зависимостей | Неверно | В образ нужно установить `git` (и `openssh-client`, если используется SSH) |
| `npm update` гарантированно обновит Git-зависимость | Ненадёжно | Для релизов явно менять Git-тег в `package.json` и lock-файл |
| Второй `npm ci --omit=dev || true` в runtime-стадии допустим | Неверно | Не скрывать ошибку установки; подготовить production `node_modules` в builder |
| `--experimental-strip-types` необходим для Node 24 | Устарело | В Node 24.12+ удаление типов включено по умолчанию |
| Обновление `diplodocHelper` автоматически обновит целевой проект | Неверно | Нужен PR/commit с обновлением зависимости либо другой явный механизм доставки обновлений |

---

## 1. Архитектура

```text
┌─────────────────────────────────────────────────────────────────┐
│                  Единый репозиторий diplodocHelper               │
│                                                                   │
│   src/plugins/  ──►  ModuleDef-модули (CLI + UX)                  │
│   src/commands/ ──►  Тонкие VS Code-обёртки                       │
│   src/extension.js ─►  Точка входа VSIX                           │
│   package.json    ─►  main, bin, files, version                   │
└─────────────────────────────────────────────────────────────────┘
               │                              │
               │ Git tag vX.Y.Z               │ тот же Git tag
               ▼                              ▼
┌─────────────────────────┐    ┌─────────────────────────┐
│  npm-пакет из Git       │    │  VSIX                  │
│  git+https / git+ssh    │    │  vsce package          │
│  bin: diplodoc-pipeline │    │  .vsix-файл            │
└─────────────────────────┘    └─────────────────────────┘
               │                              │
               ▼                              ▼
┌─────────────────────────┐    ┌─────────────────────────┐
│  Целевой проект         │    │  Компьютер техписа      │
│  package.json           │    │  Установка VSIX         │
│  package-lock.json      │    │  UX-команды VS Code     │
│  Docker build           │    └─────────────────────────┘
│  npx diplodoc-pipeline  │
└─────────────────────────┘
```

**Ключевая идея:** один и тот же исходный код выпускается двумя способами:

1. Как npm-пакет, устанавливаемый из Git-репозитория. Он предоставляет CLI-команду `diplodoc-pipeline`.
2. Как VSIX-расширение, собираемое командой `vsce package`.

Для обоих артефактов следует использовать один Git-тег, например `v2.0.2`. Это позволяет связать конкретный исходный коммит с конкретной версией npm-зависимости и VSIX.

**Важно:** Git-тег — это идентификатор версии, а не механизм доставки обновления. Целевой проект обновляется только после изменения своей зависимости и `package-lock.json`.

---

## 2. Изменения в проекте `diplodocHelper`

### 2.1. `package.json` — поля `main`, `bin` и `files`

Ниже приведён фрагмент, который нужно **внести в существующий `package.json`**, а не заменить им весь файл:

```json
{
  "name": "diplodoc-helper",
  "version": "2.0.2",
  "main": "./dist/extension.js",
  "bin": {
    "diplodoc-pipeline": "./src/plugins/run-pipeline.js"
  },
  "files": [
    "dist/**",
    "src/plugins/**/*.js",
    "src/plugins/**/*.ts",
    "src/plugins/**/*.yaml",
    "src/plugins/**/*.yml",
    "src/plugins/**/*.json",
    "!**/*.test.js",
    "!**/*.test.ts",
    "!**/__mocks__/**",
    "!**/coverage/**"
  ]
}
```

Назначение полей:

- `main` — точка входа пакета/VS Code-расширения. Файл `dist/extension.js` обязан существовать в готовом артефакте.
- `bin.diplodoc-pipeline` — команда, которую npm создаёт в `node_modules/.bin` при установке пакета.
- `files` — список файлов, включаемых в npm-пакет. Он не определяет состав VSIX.

У npm есть специальные правила упаковки: файлы, указанные в `main` и `bin`, включаются в npm-пакет независимо от списка `files`. Тем не менее оставлять их явно в списке полезно для читаемости и контроля состава пакета.

Зависимости, необходимые для работы CLI, должны находиться в `dependencies`. Инструменты только для сборки и упаковки (например, компилятор и `@vscode/vsce`) — в `devDependencies`.

Если `dist/` создаётся во время сборки и **не хранится в Git**, нужно обеспечить его создание при установке Git-зависимости. Для Git-зависимостей npm выполняет `prepare`, если такой скрипт задан; перед этим npm устанавливает зависимости и dev-зависимости самого Git-пакета. Например, если `npm run build` действительно создаёт все необходимые файлы:

```json
{
  "scripts": {
    "build": "node build.js",
    "prepare": "npm run build",
    "vscode:prepublish": "npm run build"
  }
}
```

Не добавляй эти lifecycle-скрипты механически: сначала проверь, что существующий `build` действительно готовит файлы для CLI и расширения и не запускает повторно упаковку VSIX. Если необходимые файлы уже коммитятся в Git, `prepare` может быть не нужен.

Также проверь, что в `package.json` остаются обязательные для VS Code поля расширения, в частности `publisher` и `engines.vscode`.

### 2.2. `.vscodeignore` — отдельное управление содержимым VSIX

`.vscodeignore` применяется к VSIX и не заменяет `files` из `package.json`.

Пример исключений для файлов, не требующихся при исполнении расширения:

```text
.gitignore
**/*.test.js
**/*.test.ts
**/__mocks__/**
coverage/**
.projects/**
docs/**
scripts/**
test/**
```

Не добавляй без проверки следующие исключения:

```text
src/plugins/**
**/*.ts
```

Они допустимы только в том случае, если runtime VSIX действительно не обращается к этим файлам. Если CLI или ModuleDef-модули загружаются из `src/plugins/` и содержат импорты `.ts`, исключение удалит необходимые файлы из расширения.

И наоборот: если VSIX исполняет только собранный JavaScript из `dist/`, исходные TypeScript-файлы можно исключить. Решение принимается по фактическим путям загрузки модулей, а не по общему правилу.

Проверяй содержимое VSIX после сборки, а не только сам файл `.vscodeignore`.

### 2.3. `scripts/copy-assets.js` — согласовать выходные каталоги

Скрипт копирования должен обеспечить наличие всех ресурсов, которые реально читаются из `dist/`:

- `assets/` — шаблоны, CSS и клиентские скрипты;
- `.js` и, если runtime их исполняет, `.ts` из `src/plugins/`;
- `.yaml`, `.yml` и `.json` — конфигурации плагинов.

В исходном предложении приведён фрагмент копирования YAML/JSON, но без полного контекста переменных `file`, `rel` и корневого каталога. Поэтому его нельзя безопасно вставить в существующий цикл без проверки.

При реализации проверь три условия:

1. Путь назначения сохраняет относительную структуру относительно `src/plugins/`.
2. Копируются все расширения конфигурационных файлов, которые читает загрузчик модулей.
3. Путь, по которому конфигурацию ищет CLI, совпадает с путём в обоих вариантах установки — из Git-пакета и из VSIX.

Необходимо проверить отдельно оба сценария: npm-пакет использует `bin` из `src/plugins/`, а VSIX может использовать собранные файлы из `dist/`.

### 2.4. `scripts/package.js` — pre-flight и проверка артефактов

Проверки исходного предложения полезны, но `fs.existsSync()` подтверждает только наличие файла в рабочем каталоге. Он не доказывает, что файл попадёт в готовый npm-пакет.

Добавь проверки как минимум на двух уровнях:

**До упаковки:**

```javascript
const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');

if (!pkg.bin || !pkg.bin['diplodoc-pipeline']) {
    throw new Error('package.json: отсутствует bin.diplodoc-pipeline');
}

const pipelinePath = path.resolve(__dirname, '..', pkg.bin['diplodoc-pipeline']);
if (!fs.existsSync(pipelinePath)) {
    throw new Error(`Точка входа CLI не найдена: ${pipelinePath}`);
}

if (pkg.main && !fs.existsSync(path.resolve(__dirname, '..', pkg.main))) {
    throw new Error(`Точка входа main не найдена: ${pkg.main}`);
}
```

**После подготовки npm-пакета:**

```bash
npm pack --dry-run --json
```

В выведенном списке проверь наличие:

- `package.json`;
- `src/plugins/run-pipeline.js`;
- всех модулей и конфигураций, необходимых CLI;
- `dist/extension.js` и ресурсов расширения, если они заявлены как runtime-файлы.

Отдельно собери VSIX и проверь его содержимое. Успешная проверка `npm pack` не означает, что те же файлы попали в VSIX.

### 2.5. `src/plugins/run-pipeline.js` — `shebang` и исполняемый файл

В исходном документе указано, что `shebang` уже присутствует:

```javascript
#!/usr/bin/env node
'use strict';
```

Здесь ничего добавлять не нужно, если эта строка действительно является первой строкой файла.

Дополнительно проверь исполняемый бит файла в Git для Unix-сборок:

```bash
chmod +x src/plugins/run-pipeline.js
git update-index --chmod=+x src/plugins/run-pipeline.js
```

При установке npm создаёт ссылку или shim для исполняемого файла из поля `bin` в `node_modules/.bin`. Поэтому в установленном проекте команда доступна как:

```bash
npx diplodoc-pipeline --list
```

---

## 3. Настройка целевого проекта

### 3.1. `package.json` — Git-зависимость с фиксированной версией

Поскольку `diplodoc-pipeline` нужен для сборки документации, а не для исполнения веб-сервера, логичнее поместить `diplodoc-helper` в `devDependencies`:

```json
{
  "name": "help-portal",
  "version": "1.0.0",
  "scripts": {
    "build:docs": "diplodoc-pipeline --stage=all",
    "build:docs:pre": "diplodoc-pipeline --stage=pre",
    "build:docs:post": "diplodoc-pipeline --stage=post"
  },
  "devDependencies": {
    "diplodoc-helper": "git+https://dev.azure.com/<org>/<project>/_git/diplodocHelper#v2.0.2"
  }
}
```

URL выше — пример для Azure DevOps. Для другого Git-хостинга используй HTTPS- или SSH clone URL, который выдаёт сам хостинг, но не помещай секреты в URL зависимости.

**Почему тег, а не ветка:**

- `#v2.0.2` привязывает зависимость к конкретному релизу.
- `#develop` или `#main` указывает на изменяемую ветку. Коммит, на который она указывает, со временем меняется.
- `package-lock.json` фиксирует разрешённый Git-коммит. Поэтому даже при неизменной ссылке на ветку `npm ci` использует зафиксированное в lock-файле разрешение, а не обновляет зависимость до текущей вершины ветки.

Для целевых проектов в production используй Git-теги. Ветку можно оставить для временной разработки.

**Варианты авторизации:**

Git-зависимость скачивается командой Git, а не через npm registry. Поэтому настройка вида `//<git-host>/:_authToken=...` в `.npmrc` сама по себе не авторизует Git clone.

Для локальной работы предпочтительны:

- Git Credential Manager или системный credential helper для HTTPS;
- SSH-ключ и `git+ssh` для SSH-доступа.

Не записывай PAT прямо в `package.json`, URL зависимости или `package-lock.json`: такие значения могут попасть в Git, логи и артефакты.

### 3.2. `.npmrc` — только для npm registry

`.npmrc` нужен, если проект устанавливает пакеты из приватного npm registry. Для Git-хостинга он не заменяет Git-аутентификацию.

Пример конфигурации приватного npm registry без самого секрета в файле:

```ini
@company:registry=https://registry.example.com/
//registry.example.com/:_authToken=${NPM_TOKEN}
loglevel=warn
```

Токен передаётся через переменную окружения `NPM_TOKEN` из защищённого хранилища CI или локального секрет-хранилища.

Если приватного npm registry нет, этот `.npmrc` не нужен. Если локальный `.npmrc` содержит секреты, добавь его в `.gitignore` и `.dockerignore`:

```gitignore
.npmrc
```

Не коммить файл с реальным токеном. Безопасную конфигурацию без секретов при необходимости можно хранить в репозитории отдельно.

### 3.3. Первый запуск и локальная сборка техписа

```bash
# 1. Клонировать целевой проект
git clone https://<git-host>/help-portal.git
cd help-portal

# 2. Установить зависимости строго по package-lock.json
npm ci

# 3. Проверить доступность CLI
npx diplodoc-pipeline --list

# 4. Запустить сборку
npm run build:docs
```

Для `npm ci` должен существовать актуальный `package-lock.json`, синхронизированный с `package.json`. Изменения зависимости необходимо коммитить вместе с обоими файлами.

### 3.4. Обновление `diplodoc-helper`

При выпуске новой версии, например `v2.1.0`, обновление зависимости выполняется явно:

```bash
npm install --save-dev "diplodoc-helper@git+https://dev.azure.com/<org>/<project>/_git/diplodocHelper#v2.1.0"
```

После команды нужно проверить изменения и закоммитить оба файла:

```bash
git diff -- package.json package-lock.json
git add package.json package-lock.json
git commit -m "chore: update diplodoc-helper to v2.1.0"
```

Не рассчитывай на `npm update diplodoc-helper` как на команду перехода с одного фиксированного тега на другой: если в `package.json` указан `#v2.0.2`, этот ref сам не изменится на `#v2.1.0`.

В Docker используется `npm ci`, поэтому новый helper попадёт в образ только после обновления lock-файла и запуска новой сборки.

### 3.5. VS Code — установка VSIX

Для техписа:

1. В репозитории `diplodocHelper` переключиться на релизный тег.
2. Убедиться, что сборка создаёт `dist/extension.js` и все runtime-ресурсы.
3. Выполнить упаковку:

   ```bash
   npx @vscode/vsce package
   ```

4. Проверить содержимое `.vsix`.
5. Распространить файл через корпоративный ресурс.
6. В VS Code выполнить `Ctrl+Shift+P` → `Extensions: Install from VSIX...` и выбрать файл.

VSIX можно также публиковать в VS Code Marketplace, если это соответствует правилам и политике распространения организации. Для закрытого распространения достаточно передавать сам `.vsix`.

Имя выходного файла формируется на основе метаданных расширения; не следует жёстко привязывать инструкцию к имени `build/diplodoc-helper-2.0.2.vsix`, если собственный `scripts/package.js` явно не задаёт такой путь.

---

## 4. Настройка Dockerfile целевого проекта

### 4.1. `.dockerignore`

До исправления Dockerfile добавь `.dockerignore`, чтобы локальные секреты и уже установленные зависимости не попадали в build context:

```text
.git
.vscode
node_modules
.npmrc
.env
.env.*
*.vsix
coverage
```

При необходимости добавь исключения для локальных каталогов сборки. Не исключай файлы, которые реально нужны Docker-сборке.

### 4.2. Установка Git-зависимости с BuildKit secret

В исходном варианте были две проблемы:

- в `node:24-alpine` нет Git, который npm использует для установки Git-зависимостей;
- `ARG NPM_TOKEN` и запись токена в `.npmrc` не являются безопасным способом передачи секрета в Docker build.

Ниже пример для Git-репозитория в Azure DevOps, когда используется OAuth-токен текущего Azure Pipeline — `System.AccessToken`.

```dockerfile
# syntax=docker/dockerfile:1.7

# ==========================================
# СТАДИЯ 1: СБОРКА (builder)
# ==========================================
FROM node:24-alpine AS builder
WORKDIR /app

# Git нужен npm для установки зависимости из Git-репозитория.
RUN apk add --no-cache git

# Копируем только манифесты: это позволяет кэшировать npm ci.
COPY package*.json ./

# Токен временно предоставляется BuildKit и не записывается в слой образа.
# Git использует заголовок Authorization при обращении к Azure DevOps.
RUN --mount=type=secret,id=ado-token,env=ADO_TOKEN,required=true \
    GIT_CONFIG_COUNT=1 \
    GIT_CONFIG_KEY_0=http.https://dev.azure.com/.extraheader \
    GIT_CONFIG_VALUE_0="AUTHORIZATION: bearer ${ADO_TOKEN}" \
    npm ci

# .dockerignore должен исключать node_modules, .git и секретные файлы.
COPY . .

# Запуск CLI. Можно использовать npm run build:docs,
# если скрипт определён в package.json целевого проекта.
RUN npx diplodoc-pipeline --stage=all

# Если конфигурация нужна приложению в runtime, копируем её в результат.
# Папка build должна быть создана предыдущим шагом.
COPY app-config.json ./build/app-config.json

# CLI является devDependency и больше не нужен в runtime.
RUN npm prune --omit=dev

# ==========================================
# СТАДИЯ 2: RUNTIME
# ==========================================
FROM node:24-alpine AS runtime
WORKDIR /app

COPY --from=builder --chown=node:node /app/build ./build
COPY --from=builder --chown=node:node /app/server ./server
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

RUN mkdir -p /app/data && chown -R node:node /app/data

USER node
EXPOSE 5050
CMD ["node", "server/server.js"]
```

Этот вариант предполагает, что:

- helper указан в `devDependencies` целевого проекта;
- Git URL helper использует Azure DevOps по HTTPS;
- `System.AccessToken` имеет право чтения репозитория `diplodocHelper`;
- Node.js 24.12 или новее используется для исполнения TypeScript с удалением типов, если CLI действительно загружает `.ts` напрямую;
- `build/` и `server/` содержат всё необходимое для runtime.

Если helper нужен самому серверу после сборки, его нельзя удалять через `npm prune --omit=dev`: перенеси его в `dependencies` либо измени стратегию подготовки production-зависимостей.

Если используется не Azure DevOps, замени Git-аутентификацию в `RUN` на подходящий для хостинга способ: например, BuildKit SSH mount или секретный Git credential file. Не возвращайся к `ARG` с токеном.

Если проект также устанавливает пакеты из приватного npm registry, его npm-конфигурацию можно передавать отдельным BuildKit secret, например монтируя `.npmrc` только на время `npm ci`.

### 4.3. Передача BuildKit secret локально

Для локальной сборки токен должен поступать из безопасного хранилища в переменную окружения `ADO_TOKEN`, а не записываться в Dockerfile или `package.json`.

```bash
DOCKER_BUILDKIT=1 docker build \
  --secret id=ado-token,env=ADO_TOKEN \
  -t help-portal:latest \
  .
```

В PowerShell используется соответствующая переменная окружения `$env:ADO_TOKEN`. После сборки её следует очистить.

Не помещай токен в аргументы командной строки `--build-arg`, в `ENV` Dockerfile или в обычный файл, который попадает в build context.

---

## 5. Настройка CI/CD (`dev-build-deploy.yml`)

### 5.1. Обновлённый pipeline для Azure DevOps

Ниже приведён пример, в котором:

- `System.AccessToken` передаётся в Docker BuildKit как secret для чтения Git-зависимости;
- секрет `MODERATOR_TOKEN` передаётся deploy-задаче через environment mapping, а не подставляется непосредственно в командную строку;
- build и deploy выполняются на одном self-hosted агенте, поскольку образ не публикуется в registry, а используется из локального Docker daemon.

```yaml
trigger:
  branches:
    include:
      - main

pool:
  name: Gulfstream
  demands: Agent.Name -equals gulfdocker

variables:
  - group: help-portal-secrets
  - name: IMAGE_NAME
    value: help-portal
  - name: CONTAINER_NAME
    value: help-portal-container
  - name: HOST_PORT
    value: '25050'
  - name: IMAGE_TAG
    value: $(Build.BuildId)

stages:
  - stage: Build
    displayName: 'Сборка Docker образа'
    jobs:
      - job: BuildImage
        steps:
          - checkout: self

          - task: Docker@2
            displayName: 'docker build'
            inputs:
              command: build
              repository: $(IMAGE_NAME)
              Dockerfile: $(Build.SourcesDirectory)/Dockerfile
              buildContext: $(Build.SourcesDirectory)
              tags: |
                $(IMAGE_TAG)
                latest
              arguments: --secret id=ado-token,env=ADO_TOKEN
            env:
              DOCKER_BUILDKIT: '1'
              ADO_TOKEN: $(System.AccessToken)

  - stage: Deploy
    displayName: 'Деплой контейнера'
    dependsOn: Build
    condition: succeeded()
    jobs:
      - job: DeployContainer
        steps:
          - checkout: none

          - script: |
              set -e

              echo "Удаление предыдущего контейнера..."
              docker rm -f $(CONTAINER_NAME) 2>/dev/null || true

              echo "Создание volume для БД..."
              docker volume create gulf-help-data

              echo "Запуск нового контейнера..."
              docker run -d \
                --name $(CONTAINER_NAME) \
                --restart unless-stopped \
                -p $(HOST_PORT):5050 \
                -v gulf-help-data:/app/data \
                --env MODERATOR_TOKEN \
                $(IMAGE_NAME):$(IMAGE_TAG)

              echo "Статус контейнера:"
              docker ps --filter "name=$(CONTAINER_NAME)" \
                --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
            displayName: 'Деплой'
            env:
              MODERATOR_TOKEN: $(MODERATOR_TOKEN)
```

`Docker@2` поддерживает `arguments` для команды `build`; для `buildAndPush` это поле игнорируется. Поэтому в данном варианте оставлена команда именно `build`.

Для работы Azure Git-аутентификации необходимо:

1. Разрешить job использовать OAuth token.
2. Предоставить Build Service identity право чтения репозитория `diplodocHelper`.
3. Если helper находится в другом проекте Azure DevOps, проверить межпроектные права доступа.

`System.AccessToken` предпочтительнее долгоживущего PAT для Azure Pipeline. Если применяется PAT, используй минимальные права чтения и ограниченный срок действия; не используй глобальный PAT.

### 5.2. Секреты и переменные Azure DevOps

В **Pipelines → Library → Variable groups** создай группу `help-portal-secrets` и добавь:

- `MODERATOR_TOKEN` — секрет, используемый приложением во время runtime.

Для доступа к Azure Git в показанном pipeline отдельный `NPM_TOKEN_SECRET` не требуется: используется `System.AccessToken`.

Если в `package.json` есть зависимости из приватного npm registry, добавь отдельный `NPM_TOKEN` и передавай `.npmrc` как BuildKit secret. Не смешивай токен npm registry и токен доступа к Git-репозиторию: это разные механизмы аутентификации.

Обрати внимание: передача `MODERATOR_TOKEN` через переменную окружения убирает его значение из текста shell-команды, но переменные окружения контейнера могут быть доступны пользователям с доступом к Docker daemon через `docker inspect`. Если это неприемлемо, нужно использовать механизм секретов хостинговой платформы или монтирование secret-файла и изменить приложение на чтение секрета из файла.

### 5.3. Важные ограничения примера CI/CD

- Build и Deploy используют один self-hosted агент `gulfstream/gulfdocker` и один локальный Docker daemon. Если задачи будут выполняться на разных агентах или хостах, образ нужно передавать через Docker registry либо другой артефактный канал.
- `sleep 3` не является надёжной проверкой готовности приложения. Для production стоит добавить `HEALTHCHECK` или проверку реального health endpoint.
- Очистку старых образов следует реализовать с учётом политики хранения. Не удаляй образы только по порядку строк `docker images`: у одного image ID может быть несколько тегов.
- Ветка `main` целевого проекта запускает pipeline при изменениях целевого проекта. Сам по себе новый Git-тег в репозитории `diplodocHelper` этот pipeline не запускает.

---

## 6. Рекомендуемый процесс выпуска версии

Чтобы действительно соблюдался принцип «один источник истины», предлагаю зафиксировать выпуск следующим образом.

### 6.1. Релиз `diplodocHelper`

1. Изменить код и проверить тесты.
2. Обновить версию `package.json`.
3. Создать Git-коммит и тег, например `v2.1.0`.
4. Отправить коммит и тег в удалённый репозиторий.
5. Из этого же тега собрать VSIX.
6. Проверить npm-пакет (`npm pack --dry-run --json`) и VSIX.
7. Распространить VSIX и объявить Git-тег доступным для целевых проектов.

Стандартная команда `npm version patch` (или `minor` / `major`) может обновить версию, создать коммит и Git-тег. Если текущие `bump:patch` / `bump:minor` делают это самостоятельно, проверь их реализацию и не создавай второй тег поверх уже созданного.

### 6.2. Обновление целевого проекта

После релиза:

1. Обновить Git-ref `diplodoc-helper` на новый тег в `package.json`.
2. Обновить `package-lock.json` командой `npm install`.
3. Проверить локальный запуск `npx diplodoc-pipeline --list` и сборку документации.
4. Закоммитить `package.json` и `package-lock.json`.
5. После merge запустить CI/CD, который пересоберёт Docker-образ.

### 6.3. Как автоматизировать обновление

Если требуется, чтобы после релиза `diplodocHelper` целевой проект обновлялся без ручного изменения файлов, добавь отдельную release automation:

- pipeline `diplodocHelper` реагирует на Git-тег `v*`;
- automation формирует Pull Request в целевой проект с новой ссылкой на тег и обновлённым `package-lock.json`;
- после проверки и merge PR обычный pipeline целевого проекта собирает Docker-образ.

Такой вариант сохраняет воспроизводимость и контроль изменений. Не рекомендую заставлять production-сборку каждый раз скачивать «последний `main`»: результат сборки тогда может измениться без коммита в целевом проекте.

---

## 7. Итоговая проверка перед вводом схемы в эксплуатацию

### Репозиторий `diplodocHelper`

- [ ] `package.json` содержит согласованные `version`, `main`, `bin` и `files`.
- [ ] `src/plugins/run-pipeline.js` существует, начинается с `#!/usr/bin/env node` и имеет нужные права.
- [ ] Все модули и YAML/JSON-конфигурации входят в npm-пакет.
- [ ] Все runtime-файлы расширения входят в VSIX.
- [ ] `npm pack --dry-run --json` показывает корректный состав пакета.
- [ ] VSIX проверен отдельно.
- [ ] npm-пакет и VSIX собираются из одного Git-тега.
- [ ] Если `dist/` не хранится в Git, Git-зависимость корректно создаёт его через `prepare`.

### Целевой проект

- [ ] `diplodoc-helper` указан в `devDependencies`, если CLI нужен только во время сборки.
- [ ] `package.json` содержит фиксированный релизный Git-тег.
- [ ] `package-lock.json` закоммичен и синхронизирован с `package.json`.
- [ ] Локальный `npm ci` и запуск CLI проходят успешно.
- [ ] Git-аутентификация настроена средствами Git, а не только через `.npmrc`.

### Docker и CI/CD

- [ ] В builder-образе установлен Git.
- [ ] `.dockerignore` исключает `.npmrc`, локальные секреты, `.git` и `node_modules`.
- [ ] Git-токен передаётся через BuildKit secret или SSH mount, а не через `ARG`.
- [ ] Build Service identity имеет read-доступ к Git-репозиторию helper.
- [ ] `npm ci` выполняется по lock-файлу.
- [ ] CLI исключён из runtime через `npm prune --omit=dev`, если он действительно нужен только во время сборки.
- [ ] Runtime-стадия не выполняет повторную установку зависимостей с подавлением ошибок.
- [ ] Проверено, что Build и Deploy работают с одним Docker daemon либо образ передаётся через registry.
- [ ] Секреты приложения не записаны в Dockerfile, package.json, lock-файлы и логи.

---

## 8. Технические примечания

### 8.1. Node.js и TypeScript

Для Node.js 24.12 и новее встроенное удаление TypeScript-типов включено по умолчанию и имеет стабильный статус. Поэтому команда может выглядеть просто так:

```bash
npx diplodoc-pipeline --stage=all
```

В `NODE_OPTIONS` больше не требуется добавлять `--experimental-strip-types`. Также не рекомендуется глобально добавлять `--no-warnings`: это скроет не только сообщение о TypeScript, но и другие полезные предупреждения.

Встроенная поддержка TypeScript в Node — это удаление типов, а не полноценная компиляция и не проверка типов. Node не использует `tsconfig.json` для разрешения `paths`; синтаксис, требующий генерации JavaScript-кода (например, некоторые enum и parameter properties), требует дополнительной настройки/трансформации. Если ModuleDef-модули используют такие возможности, следует собирать их компилятором или применять отдельный TypeScript runtime loader.

### 8.2. Что именно означает «один источник истины»

Единый источник истины — это один исходный репозиторий и один релизный Git-тег для обоих артефактов. Это не означает, что все потребители автоматически переключаются на последний коммит.

Фиксация версии в `package-lock.json` и явное обновление зависимости — часть корректной схемы, а не препятствие автоматизации. Если обновления должны инициироваться автоматически, автоматизируется создание PR с обновлением версии, а не скрытая подмена зависимости во время production-сборки.

---

## 9. Ссылки на документацию

- [npm: package.json — `files`, `main`, `bin`](https://docs.npmjs.com/cli/v11/configuring-npm/package-json)
- [npm: npm install — package-lock и Git URL dependencies](https://docs.npmjs.com/cli/v11/commands/npm-install)
- [npm: npm update](https://docs.npmjs.com/cli/v11/commands/npm-update/)
- [Visual Studio Code: Publishing Extensions и `.vscodeignore`](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)
- [Docker: Build secrets](https://docs.docker.com/build/building/secrets/)
- [Official Node.js Docker image: Alpine и дополнительные инструменты](https://github.com/nodejs/docker-node)
- [Node.js 24: TypeScript type stripping](https://nodejs.org/download/release/latest-v24.x/docs/api/typescript.html)
- [Azure DevOps: Git authentication overview](https://learn.microsoft.com/en-us/azure/devops/repos/git/auth-overview?view=azure-devops)
- [Azure DevOps: Build Azure Repos Git repositories и `System.AccessToken`](https://learn.microsoft.com/en-us/azure/devops/pipelines/repos/azure-repos-git?view=azure-devops)
- [Azure DevOps: Secret variables](https://learn.microsoft.com/en-us/azure/devops/pipelines/process/variables?view=azure-devops)
- [Azure Pipelines: Docker@2](https://learn.microsoft.com/en-us/azure/devops/pipelines/tasks/build/docker?view=azure-devops)