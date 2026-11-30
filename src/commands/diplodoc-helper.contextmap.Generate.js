'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../nls_ts.js');

// Импортируем уже существующие модули
const { periodicStatModule } = require('../plugins/reportPeriodicStat/periodicStat.module.ts');
const { periodicTableModule } = require('../plugins/reportPeriodicTable/periodicTable.module.ts');
const { periodicTableContextModule } = require('../plugins/reportPeriodicTableContext/periodicTableContext.module.ts');
const { periodicTableHelpTagModule } = require('../plugins/reportPeriodicTableHelpTag/periodicTableHelpTag.module.ts');

async function ux_contextmap_generate() {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        vscode.window.showWarningMessage('Откройте папку проекта документации.');
        return;
    }

    const modulesToRun = [
        { name: 'Статистика', module: periodicStatModule },
        { name: 'Размеры (bytescounter)', module: periodicTableModule },
        { name: 'Контексты (contextmap)', module: periodicTableContextModule },
        { name: 'Хелптэги (helptagmap)', module: periodicTableHelpTagModule },
    ];

    /**
     * @type {string[]}
     */
    const failedModules = [];

    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: 'Генерация отчётов (contextmap)...',
            cancellable: false,
        },
        async (progress) => {
            const step = 100 / modulesToRun.length;
            for (let i = 0; i < modulesToRun.length; i++) {
                const { name, module } = modulesToRun[i];
                progress.report({ message: `Генерация: ${name}...`, increment: step });
                try {
                    const impl = await module.load();
                    await impl.run({
                        workspaceFolders,
                        uiMode: 'vscode',
                    });
                } catch (err) {
                    const msg = err instanceof Error ? err.message : String(err);
                    console.error(`[contextmap] Ошибка в модуле ${name}:`, msg);
                    failedModules.push(`${name} (${msg})`);
                }
            }
        }
    );

    if (failedModules.length > 0) {
        vscode.window.showErrorMessage(
            `Ошибка генерации отчётов:\n${failedModules.join('\n')}`
        );
    } else {
        vscode.window.showInformationMessage(
            'Отчёты успешно сгенерированы: bytescounter.html, contextmap.html, helptagmap.html'
        );
    }
}

/**
 * @param {string} template_path
 */
async function export_template(template_path) {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) return;

    const projectRoot = workspaceFolders[0].uri.fsPath;
    const BUILD_ROOT = path.join(projectRoot, 'build').replace(/\\/g, '/');

    try {
        const targetUri = vscode.Uri.file(path.join(BUILD_ROOT, 'page-template.html'));
        await vscode.workspace.fs.createDirectory(vscode.Uri.file(BUILD_ROOT));
        await vscode.workspace.fs.copy(vscode.Uri.file(template_path), targetUri, { overwrite: true });
    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Ошибка при экспорте шаблона: ${msg}`);
    }
}

module.exports = { ux_contextmap_generate, export_template };