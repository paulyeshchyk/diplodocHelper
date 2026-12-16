// src/extension.js

const vscode = require('vscode');
const { setupDiplodocConfigChangeWatcher, DiplodocConfigSharedInstance } = require('./config/vscode.config.manager.js');
const { initNls } = require('./nls_loader');
const { buildAllHandlers } = require('./contrib/build.ts');
const { COMMANDS, INTERNAL_HANDLERS, CONFIG_KEY } = require('./contrib/index.ts');
const { ContextManager } = require('./ContextMenuManager');
const { BrokenLinkCodeActionProvider } = require('./commands/vscode.linter.links.brokenLinkCodeActionProvider');
const { parseClipboardLink } = require('./commands/diplodoc-helper.link.Paste');
const { AbbrCodeActionProvider } = require('./commands/vscode.abbr.CodeActionProvider');
const { AbbrHighlighter } = require('./commands/vscode.abbr.Highlighter');
const { TermCodeActionProvider } = require('./commands/vscode.term.CodeActionProvider');
const { TermHighlighter } = require('./commands/vscode.term.Highlighter');
const { LinkCollapseDecorator } = require('./plugins/linkFolding/link.collapse.decorator.js');
const { MarkdownFormatDecorator } = require('./plugins/mdFolding/markdown.format.decorator.js');
const { MarkdownTableDecorator } = require('./plugins/mdFolding/markdown.table.decorator.js');
const { FrontmatterFormatDecorator } = require('./plugins/decorators/FrontmatterFormatDecorator.js');

/** @type {ContextManager | null} */
let contextManager = null;

/**
 * @param {vscode.ExtensionContext} context
 */
function registerDecorators(context) {


    const version = context.extension.packageJSON.version;
    const config = vscode.workspace.getConfiguration('diplodoc-helper');

    if (config.get('version') !== version) {
        config.update('version', version, vscode.ConfigurationTarget.Global);
    }

    context.subscriptions.push({
        dispose: () => {
            if (timeout) {
                clearTimeout(timeout);
                timeout = undefined;
            }
        },
    });

    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration('diplodoc-helper.version')) {
                const config = vscode.workspace.getConfiguration('diplodoc-helper');
                if (config.get('version') !== version) {
                    config.update('version', version, vscode.ConfigurationTarget.Global);
                }
            }

            if (
                event.affectsConfiguration('diplodoc-helper.collapseLinkUrls') ||
                event.affectsConfiguration('diplodoc-helper.collapseLinkMinLength') ||
                event.affectsConfiguration('diplodoc-helper.collapseFigcaptionAttrs')
            ) {
                triggerUpdateDecorations();
            }
        })
    );

    const frontmatterDecorator = new FrontmatterFormatDecorator();
    context.subscriptions.push(frontmatterDecorator);
    // Прокинуть общий экземпляр в командный модуль.
    require('./commands/diplodoc-helper.linter.frontmatter.js').setDecorator(frontmatterDecorator);


    const linkDecorator = new LinkCollapseDecorator();
    context.subscriptions.push(linkDecorator);

    const formatDecorator = new MarkdownFormatDecorator();
    context.subscriptions.push(formatDecorator);

    const tableDecorator = new MarkdownTableDecorator();
    context.subscriptions.push(tableDecorator);

    /**
     * @type {string | number | NodeJS.Timeout | undefined}
     */
    let timeout = undefined;

    function triggerUpdateDecorations(throttle = false) {
        if (timeout) {
            clearTimeout(timeout);
            timeout = undefined;
        }
        if (throttle) {
            timeout = setTimeout(() => {
                linkDecorator.updateDecorations(vscode.window.activeTextEditor);
                formatDecorator.updateDecorations(vscode.window.activeTextEditor);
                tableDecorator.updateDecorations(vscode.window.activeTextEditor);
            }, 150);
        } else {
            linkDecorator.updateDecorations(vscode.window.activeTextEditor);
            formatDecorator.updateDecorations(vscode.window.activeTextEditor);
            tableDecorator.updateDecorations(vscode.window.activeTextEditor);
        }
    }

    // Первичный запуск при активации
    if (vscode.window.activeTextEditor) {
        triggerUpdateDecorations();
    }

    // Переключение вкладок
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(() => {
            triggerUpdateDecorations();
        })
    );

    // Редактирование текста документа
    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument((event) => {
            if (
                vscode.window.activeTextEditor &&
                event.document === vscode.window.activeTextEditor.document
            ) {
                triggerUpdateDecorations(true);
            }
        })
    );

    // Перемещение курсора (чтобы ссылка разворачивалась при клике/наведении курсора)
    context.subscriptions.push(
        vscode.window.onDidChangeTextEditorSelection((event) => {
            if (event.textEditor === vscode.window.activeTextEditor) {
                triggerUpdateDecorations();
            }
        })
    );
}

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    console.log(`Diplodoc Helper активирован (${context.extension.packageJSON.version})`);

    setupDiplodocConfigChangeWatcher();
    require('./config/vscode.config.manager.js').DiplodocConfigSharedInstance();
    const locale = vscode.env.language;
    const rootPath = context.extensionPath;
    initNls(locale, rootPath);

    const commandHandlers = buildAllHandlers(COMMANDS, INTERNAL_HANDLERS);
    // Регистрируем все команды из реестра
    const registeredCommands = [];
    for (const [commandName, handler] of Object.entries(commandHandlers)) {
        const cmd = vscode.commands.registerCommand(commandName, handler);
        registeredCommands.push(cmd);
    }


    registerDecorators(context);

    context.subscriptions.push(...registeredCommands);

    // Регистрируем остальные провайдеры
    context.subscriptions.push(
        vscode.languages.registerCodeActionsProvider({ language: 'markdown' }, new BrokenLinkCodeActionProvider())
    );
    context.subscriptions.push(
        vscode.languages.registerCodeActionsProvider({ language: 'markdown' }, new AbbrCodeActionProvider())
    );
    context.subscriptions.push(
        vscode.languages.registerCodeActionsProvider({ language: 'markdown' }, new TermCodeActionProvider())
    );

    // Подсветка <abbr>…</abbr> в markdown-редакторе
    const abbrHighlighter = new AbbrHighlighter(context);
    context.subscriptions.push(abbrHighlighter);
    const termHighlighter = new TermHighlighter(context);
    context.subscriptions.push(termHighlighter);

    // Настройка контекстного менеджера
    const config = DiplodocConfigSharedInstance();
    contextManager = new ContextManager(config.usePollingForContext, config.contextPollingInterval, context);
    contextManager.registerContextKey('diplodoc-helper:canPasteMarkdownLink', async () => {
        try {
            const clipboardText = await vscode.env.clipboard.readText();
            const link = parseClipboardLink(clipboardText);
            return link !== null;
        } catch (error) {
            console.error('Ошибка при проверке ссылки:', error);
            return false;
        }
    });
}

function deactivate() {
    try {
        if (contextManager !== null) {
            contextManager.forceStop();
            contextManager = null;
        }
    } catch (error) {
        console.error('deactivate failed:', error);
    }
}

module.exports = {
    activate,
    deactivate,
};
