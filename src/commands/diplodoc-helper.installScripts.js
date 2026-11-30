'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../nls_ts.js');
const { installScriptsModule } = require('../plugins/installer/install.scripts.module.ts');

/**
 * @param {string} targetDir
 */
function validateTargetDirectory(targetDir) {
    const hasPackageJson = fs.existsSync(path.join(targetDir, 'package.json'));
    const docsDir = path.join(targetDir, 'docs');
    const hasDocsFolder = fs.existsSync(docsDir) && fs.statSync(docsDir).isDirectory();
    const yfmMarkers = ['.yfm', 'presets.yaml', 'theme.yaml'];
    const hasYfmInDocs = hasDocsFolder && yfmMarkers.some(marker => fs.existsSync(path.join(docsDir, marker)));
    const isInsideDocs = yfmMarkers.some(marker => fs.existsSync(path.join(targetDir, marker)));

    const isValid = (hasPackageJson || hasDocsFolder) && (hasYfmInDocs || isInsideDocs);
    const missingMarkers = [];
    if (!hasPackageJson) missingMarkers.push('package.json');
    if (!hasDocsFolder && !isInsideDocs) missingMarkers.push('папка docs/');

    return { isValid, isInsideDocs, missingMarkers };
}

async function ux_install_scripts() {
    const extensionId = 'paulyestchick.diplodochelper';
    const extension = vscode.extensions.getExtension(extensionId);
    if (!extension) {
        vscode.window.showErrorMessage(`❌ Не удалось найти расширение с ID "${extensionId}".`);
        return;
    }

    const guideChoice = await vscode.window.showInformationMessage(
        `📁 Инструкция по установке скриптов сборки\n` +
        `Вам потребуется выбрать КОРНЕВУЮ папку проекта Diplodoc/YFM.\n` +
        `Признаки правильной папки:\n` +
        `• Содержит файл package.json\n` +
        `• Содержит папку docs (внутри которой лежат .yfm, presets.yaml или папки ru/en)\n` +
        `Скрипты (plugins и server) будут скопированы прямо в выбранную директорию.`,
        { modal: true },
        'Выбрать папку'
    );

    if (guideChoice !== 'Выбрать папку') return;

    const uri = await vscode.window.showOpenDialog({
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        openLabel: 'Установить в эту папку',
        title: 'Выберите корень проекта Diplodoc'
    });

    if (!uri || uri.length === 0) return;

    let targetDir = uri[0].fsPath;
    let validation = validateTargetDirectory(targetDir);

    if (validation.isInsideDocs) {
        const parentDir = path.dirname(targetDir);
        const choice = await vscode.window.showWarningMessage(
            `Вы выбрали папку "docs". Установить плагины в корень проекта (${path.basename(parentDir)})?`,
            { modal: true },
            'Да, в корень проекта',
            'Оставить выбранную папку'
        );
        if (!choice) return;
        if (choice === 'Да, в корень проекта') {
            targetDir = parentDir;
            validation = validateTargetDirectory(targetDir);
        }
    }

    if (!validation.isValid) {
        const missingText = validation.missingMarkers.join(', ');
        const confirm = await vscode.window.showWarningMessage(
            `⚠️ Выбранная папка не похожа на корень проекта Diplodoc (не найдены: ${missingText}). Всё равно продолжить установку?`,
            { modal: true },
            'Установить всё равно'
        );
        if (confirm !== 'Установить всё равно') return;
    }

    try {
        const impl = await installScriptsModule.load();
        await impl.run({
            targetDir,
            extensionPath: extension.extensionPath,
            uiMode: 'vscode',
        });

        const action = await vscode.window.showInformationMessage(
            `✅ Скрипты успешно установлены в:\n${targetDir}`,
            'Показать в проводнике'
        );
        if (action === 'Показать в проводнике') {
            vscode.env.openExternal(vscode.Uri.file(targetDir));
        }
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`❌ Ошибка установки скриптов: ${msg}`);
    }
}

module.exports = { ux_install_scripts };