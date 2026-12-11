---
title: 1.1.4. Установка DiplodocHelper
sectionType: Page
pureTitle: 1.1.4. Установка DiplodocHelper
sectionIndex: ""
---

**DiplodocHelper** — симбиоз VSIX-расширения и Node.js-скриптов (плагинов). Расширение даёт удобные команды в VS Code, плагины — выполняют основную работу (в том числе формирование карты фич).

## 3.1. VSIX-расширение

Далее описаны шаги по созданию и установке расширения DiplodocHelper.

- Создайте связь с репозиторием [git](https://github.com/paulyeshchyk/diplodocHelper):

  ```bash
  git clone https://github.com/paulyeshchyk/diplodocHelper.git
  cd diplodocHelper
  ```

- Убедитесь, что текущая ветка называется `main`:

  ```bash
  git branch --show-current
  # main
  ```

- Используя VS Code, <div id='papkaproyekta' class='diplodocanchor'>откройте <b>папку</b></div>, полученную из репозитория:

  ```bash
  code .
  ```

- Соберите VSIX, используя задачу **«Build: Production (VSIX)»**. В случае успешной сборки vsix-файл будет размещён в папке `build`:

  ```bash
  ls build
  # diplodocHelper-<version>.vsix
  ```

- Установите `VSIX` как дополнение к своему VS Code:

  ```bash
  code --install-extension build/diplodocHelper-<version>.vsix
  ```

## 3.2. Скрипты для использования в проекте

Помимо VSIX, для проекта понадобятся ещё скрипты. Скрипты нужно в ручном режиме перенести в собственный проект. Для этого:

- Откройте [папку](#papkaproyekta) проекта «DiplodocHelper».
- Скопируйте папку `plugins` в собственный проект:

  ```bash
  cp -r /path/to/diplodocHelper/plugins /path/to/my-project/
  ```

  > На Windows: `xcopy /E /I diplodocHelper\plugins my-project\plugins`

## Проверка

- В VS Code -> Extensions -> «DiplodocHelper» присутствует в списке установленных.
- В проекте появилась папка `plugins`.
- Команда палитры `DiplodocHelper: ...` доступна.

<!-- TODO: добавь скриншот списка расширений и содержимого папки plugins -->