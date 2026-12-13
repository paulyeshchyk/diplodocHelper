// src/plugins/linter/linter.yaml.js
'use strict';

const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const SKIP_DIRS = new Set([
    'node_modules', '.git', 'dist', 'out', 'build',
    '.vscode-test', 'coverage', '.cache',
]);

/**
 * @typedef {Object} YamlIssue
 * @property {string} filePath
 * @property {'error'|'warning'} severity
 * @property {string} reason
 * @property {string} [details]
 */

/**
 * @typedef {Object} YamlValidationResult
 * @property {boolean} success
 * @property {number} totalFiles
 * @property {YamlIssue[]} issues
 * @property {string[]} modifiedFiles
 */

/**
 * Находит байты `\r`, за которыми НЕ следует `\n` (lone CR).
 * Именно они ломают разбор `yaml` (YAML 1.2 не считает `\r` line break).
 * @param {Buffer} buf
 * @returns {number[]} offsets
 */
function findLoneCr(buf) {
    const offsets = [];
    for (let i = 0; i < buf.length; i++) {
        if (buf[i] === 0x0d && (i + 1 >= buf.length || buf[i + 1] !== 0x0a)) {
            offsets.push(i);
        }
    }
    return offsets;
}

/**
 * Доминирующий line ending файла.
 * @param {string} content
 * @returns {'\r\n'|'\n'}
 */
function dominantEol(content) {
    const crlf = (content.match(/\r\n/g) || []).length;
    const lf = (content.match(/(?<!\r)\n/g) || []).length;
    return crlf >= lf ? '\r\n' : '\n';
}

/**
 * @param {string} content
 * @param {'\r\n'|'\n'} eol
 * @returns {string}
 */
function normalizeEol(content, eol) {
    return content.replace(/\r\n|\r|\n/g, eol);
}

/**
 * Проверяет/нормализует один файл.
 * @param {string} filePath
 * @param {{ fix?: boolean }} opts
 * @returns {{ issues: YamlIssue[], modified: boolean }}
 */
function validateFile(filePath, opts) {
    /** @type {YamlIssue[]} */
    const issues = [];
    let modified = false;

    let buf;
    try {
        buf = fs.readFileSync(filePath);
    } catch (e) {
        issues.push({
            filePath,
            severity: 'error',
            reason: 'Не удалось прочитать файл',
            details: e instanceof Error ? e.message : String(e),
        });
        return { issues, modified };
    }

    const loneCr = findLoneCr(buf);
    let content = buf.toString('utf8');

    if (loneCr.length > 0) {
        if (opts.fix) {
            const eol = dominantEol(content);
            const fixed = normalizeEol(content, eol);
            try {
                fs.writeFileSync(filePath, fixed, 'utf8');
                modified = true;
                content = fixed;
            } catch (e) {
                issues.push({
                    filePath,
                    severity: 'error',
                    reason: 'Не удалось нормализовать line endings',
                    details: e instanceof Error ? e.message : String(e),
                });
                return { issues, modified };
            }
        } else {
            issues.push({
                filePath,
                severity: 'error',
                reason: `Lone CR (CR без LF): ${loneCr.length}`,
                details: `Первый оффсет: ${loneCr[0]}. Запустите с --fix, чтобы нормализовать.`,
            });
        }
    }

    try {
        YAML.parse(content);
    } catch (e) {
        issues.push({
            filePath,
            severity: 'error',
            reason: 'YAML parse error',
            details: e instanceof Error ? e.message : String(e),
        });
    }

    return { issues, modified };
}

/**
 * Рекурсивная валидация всех `.yaml`/`.yml`.
 * @param {string} rootDir
 * @param {{ fix?: boolean, extensions?: string[] }} [opts]
 * @returns {YamlValidationResult}
 */
function validateYamlFiles(rootDir, opts) {
    const options = opts || {};
    const fix = options.fix === true;
    const extensions = new Set(
        (options.extensions || ['.yaml', '.yml']).map(e => e.toLowerCase()),
    );

    if (!rootDir || !fs.existsSync(rootDir)) {
        return { success: false, totalFiles: 0, issues: [], modifiedFiles: [] };
    }

    /** @type {YamlIssue[]} */
    const issues = [];
    /**
     * @type {string[]}
     */
    const modifiedFiles = [];
    let totalFiles = 0;

    /** @param {string} dir */
    function walk(dir) {
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.')) continue;
            if (SKIP_DIRS.has(entry.name)) continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            } else if (entry.isFile() && extensions.has(path.extname(entry.name).toLowerCase())) {
                totalFiles++;
                const r = validateFile(full, { fix });
                if (r.modified) modifiedFiles.push(full);
                issues.push(...r.issues);
            }
        }
    }

    walk(rootDir);

    return {
        success: issues.length === 0,
        totalFiles,
        issues,
        modifiedFiles,
    };
}

/**
 * Кастомная ошибка: собирает пути и причины в один message.
 * `.issues` доступен для программной обработки.
 */
class YamlValidationError extends Error {
    /**
     * @param {YamlValidationResult} result
     */
    constructor(result) {
        const body = result.issues
            .map(i => `  • ${i.filePath} — ${i.reason}` +
                (i.details ? `\n      ${i.details}` : ''))
            .join('\n');
        super(`Невалидные YAML-файлы (${result.issues.length} из ${result.totalFiles}):\n${body}`);
        this.name = 'YamlValidationError';
        this.issues = result.issues;
        this.totalFiles = result.totalFiles;
    }
}

module.exports = {
    validateYamlFiles,
    validateFile,
    findLoneCr,
    dominantEol,
    normalizeEol,
    YamlValidationError,
};