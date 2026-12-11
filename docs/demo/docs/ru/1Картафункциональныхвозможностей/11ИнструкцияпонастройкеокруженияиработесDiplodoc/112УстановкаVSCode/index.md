---
title: 1.1.2. Установка VS Code
sectionType: Page
pureTitle: 1.1.2. Установка VS Code
sectionIndex: ""
---

## Зачем нужен VS Code

VS Code — редактор, в котором будет:

- собираться и устанавливаться VSIX-расширение **DiplodocHelper**;
- вестись работа с markdown-документами и YAML-конфигурациями;
- запускаться задачи (`tasks.json`) и плагины.

## Установка

### Windows / macOS

1. Скачай VS Code с [code.visualstudio.com](https://code.visualstudio.com/).
2. Установи стандартным способом.
3. (Windows) При установке отметь «Add to PATH» — это нужно для команды `code`.

### Linux (Ubuntu / Debian)

```bash
sudo apt-get install -y wget gpg
wget -qO- https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor > packages.microsoft.gpg
sudo install -D -o root -g root -m 644 packages.microsoft.gpg /etc/apt/keyrings/packages.microsoft.gpg
sudo sh -c 'echo "deb [arch=amd64,arm64,armhf signed-by=/etc/apt/keyrings/packages.microsoft.gpg] https://packages.microsoft.com/repos/code stable main" > /etc/apt/sources.list.d/vscode.list'
sudo apt update
sudo apt install -y code
```

## Проверка

```bash
code --version
```

Ожидаемый вывод — три строки: версия, хэш коммита, архитектура.

## Настройка команды `code`

Если `code` не находится:

- **Windows**: переустанови с галочкой «Add to PATH».
- **macOS**: выполни `Shell Command: Install 'code' command in PATH` из палитры команд (`Cmd+Shift+P`).
- **Linux**: команда ставится вместе с пакетом.

<!-- TODO: при необходимости вставь скриншот окна VS Code -->