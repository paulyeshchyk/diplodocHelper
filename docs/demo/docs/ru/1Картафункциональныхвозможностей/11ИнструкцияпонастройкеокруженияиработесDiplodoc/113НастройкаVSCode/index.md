---
title: 1.1.3. Настройка VS Code
sectionType: Page
pureTitle: 1.1.3. Настройка VS Code
sectionIndex: ""
---


## Рекомендуемые расширения

Установи из маркетплейса (или через `code --install-extension`):

```bash
code --install-extension yandex-cloud.yfm
code --install-extension yzhang.markdown-all-in-one
code --install-extension redhat.vscode-yaml
```

| Расширение                   | Назначение                                       |
| ---------------------------- | ------------------------------------------------ |
| `yandex-cloud.yfm`           | Подсветка и валидация YFM                        |
| `yzhang.markdown-all-in-one` | Удобная работа с Markdown                        |
| `redhat.vscode-yaml`         | Валидация YAML (`toc.yaml`, `.yfm`, frontmatter) |

## Рабочие настройки (`.vscode/settings.json`)

Создай файл в корне проекта:

```json
{
  "editor.formatOnSave": true,
  "editor.tabSize": 2,
  "[markdown]": {
    "editor.defaultFormatter": "yzhang.markdown-all-in-one"
  },
  "[yaml]": {
    "editor.defaultFormatter": "redhat.vscode-yaml"
  },
  "yaml.schemas": {
    "./schemas/toc.schema.json": "toc.yaml"
  },
  "files.exclude": {
    "**/node_modules": true,
    "**/build": true
  },
  "search.exclude": {
    "**/node_modules": true,
    "**/build": true
  }
}
```

## Задачи (`.vscode/tasks.json`)

Чтобы запускать сборку/предпросмотр из VS Code:

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "Diplodoc: serve",
      "type": "shell",
      "command": "npx @diplodoc/cli serve",
      "problemMatcher": []
    },
    {
      "label": "Diplodoc: build",
      "type": "shell",
      "command": "npx @diplodoc/cli build",
      "problemMatcher": []
    }
  ]
}
```

Запуск: `Ctrl+Shift+B` -> выбрать задачу.

## Проверка

- Открой любой `.md` из `docs/` — YFM-разметка подсвечивается.
- Открой `toc.yaml` — работает валидация.
- Задача «Diplodoc: serve» доступна в палитре задач.

<!-- TODO: скриншоты панели расширений и списка задач -->