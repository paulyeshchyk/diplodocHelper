// @ts-nocheck
// src/plugins/linter/linter.section-index.js
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const { collectMdFiles, loadTocYaml } = require('./linter.links.js');

const DEFAULT_TYPES = ['Page'];
const KNOWN_TYPES = ['Page', 'Chapter', 'Section', 'Part'];
const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out',
  '.vscode-test', 'coverage', '.cache',
]);


/**
 * @typedef {{line: number;character: number;endCharacter: number;}} FieldRange
 * @typedef {{filePath: string;line: number;character: number;endCharacter: number;
    severity: 'warning' | 'error';message: string;
    title: string;sectionIndex: string;expectedIndex: string;}} SectionIndexIssue
 * @typedef {{success: boolean;reason?: string;totalIssues: number;totalFixed: number;
    issues: SectionIndexIssue[];allMdFiles: string[];roots: string[];}} SectionIndexResult
 * @param {string} content
 */
function parseFrontmatter(content) {
  if (typeof content !== 'string') return null;
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  try {
    const data = yaml.load(m[1]);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

/**
 * Извлекает числовой префикс из title (ведущие цифры + внутренние разделители).
 * Хвостовой разделитель (`57.3.1.`) отбрасывается.
 *   '57.1.1 Импорт КТД'         → '57.1.1'
 *   '57.3.1. Рабочие центры'    → '57.3.1'
 *   '12 Расцеховка'             → '12'
 *   'Импорт КТД'                → null
 * @param {unknown} title
 * @returns {string|null}
 */
function extractIndexPrefix(title) {
  if (typeof title !== 'string') return null;
  const m = title.match(/^\s*(\d+(?:[.\-_/]\d+)*)/);
  return m ? m[1] : null;
}

/**
 * Находит позицию значения поля в frontmatter (line, character..endCharacter).
 * @param {string} content
 * @param {string} fieldName
 * @returns {FieldRange|null}
 */
function findFieldRange(content, fieldName) {
  const lines = content.split('\n');
  const re = new RegExp(`^(\\s*${fieldName}\\s*:\\s*)(.*?)(\\s*)$`);
  let inFront = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && /^---\s*$/.test(line)) { inFront = true; continue; }
    if (inFront && /^---\s*$/.test(line)) break;
    if (inFront) {
      const m = line.match(re);
      if (m) {
        const start = m[1].length;
        const value = m[2];
        return {
          line: i,
          character: start,
          endCharacter: start + Math.max(value.length, 1),
        };
      }
    }
  }
  return null;
}

/**
 * @param {string} content
 * @param {string | undefined} newValue
 */
function setSectionIndex(content, newValue) {
  const lines = content.split('\n');
  const valueRe = /^(\s*sectionIndex\s*:\s*)(.*?)(\s*)$/;
  const titleRe = /^\s*title\s*:/;
  let inFront = false;
  let titleLine = -1;
  let closingLine = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && /^---\s*$/.test(line)) { inFront = true; continue; }
    if (inFront && /^---\s*$/.test(line)) { closingLine = i; break; }
    if (inFront) {
      const vm = line.match(valueRe);
      if (vm) {
        lines[i] = vm[1] + newValue;
        return lines.join('\n');
      }
      if (titleLine === -1 && titleRe.test(line)) titleLine = i;
    }
  }
  if (closingLine === -1) return null;
  const insertAt = titleLine !== -1 ? titleLine + 1 : closingLine;
  lines.splice(insertAt, 0, `sectionIndex: ${newValue}`);
  return lines.join('\n');
}

/**
 * BFS-поиск «корней документации» (директорий с toc.yaml).
 * - если `baseDir/toc.yaml` есть → возвращаем [baseDir] (неглубокая семантика сохраняется);
 * - иначе идём в ширину; как только встретили toc.yaml — фиксируем директорию и **не углубляемся**.
 * @param {string} baseDir
 * @returns {string[]}
 */
function findDocsRoots(baseDir) {
  if (!baseDir || typeof baseDir !== 'string') return [];
  if (fs.existsSync(path.join(baseDir, 'toc.yaml'))) return [baseDir];

  const roots = [];
  const queue = [baseDir];
  while (queue.length) {
    const dir = queue.shift();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }

    if (entries.some(e => e.isFile() && e.name === 'toc.yaml')) {
      roots.push(dir);
      continue; // ветку не углубляем
    }
    for (const e of entries) {
      if (e.isDirectory() && !SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) {
        queue.push(path.join(dir, e.name));
      }
    }
  }
  return roots;
}

/**
 * @param {string} rootDir
 * @param {string | any[]} types
 * @param {boolean} fix
 */
function lintSingleRoot(rootDir, types, fix) {
  /** @type {SectionIndexIssue[]} */
  const issues = [];
  let totalFixed = 0;
  const allMdFiles = [];

  const tocPath = path.join(rootDir, 'toc.yaml');
  let tocDoc;
  try {
    tocDoc = loadTocYaml(tocPath);
  } catch {
    return { issues, totalFixed, allMdFiles };
  }
  const entries = Array.isArray(tocDoc) ? tocDoc : tocDoc?.items || [];
  const mdFiles = collectMdFiles(entries, rootDir);
  allMdFiles.push(...mdFiles);

  for (const mdFilePath of mdFiles) {
    let content;
    try { content = fs.readFileSync(mdFilePath, 'utf8'); } catch { continue; }

    const fm = parseFrontmatter(content);
    if (!fm) continue;
    if (!types.includes(fm.sectionType)) continue;

    const title = fm.title == null ? '' : String(fm.title);
    const prefix = extractIndexPrefix(title);
    if (!prefix) continue;

    const currentIndex = fm.sectionIndex == null ? '' : String(fm.sectionIndex);
    if (currentIndex === prefix) continue;

    // --- позиция и сообщение ---
    let range;
    let message;
    if (currentIndex === '') {
      // поля нет — подсвечиваем title (там же лежит ожидаемый префикс)
      range = findFieldRange(content, 'title') || { line: 0, character: 0, endCharacter: 1 };
      message = `sectionIndex отсутствует — ожидается "${prefix}"`;
    } else {
      range = findFieldRange(content, 'sectionIndex') || { line: 0, character: 0, endCharacter: 1 };
      message = `sectionIndex "${currentIndex}" не соответствует префиксу title "${prefix}"`;
    }

    if (fix) {
      const updated = setSectionIndex(content, prefix);
      if (updated && updated !== content) {
        try {
          fs.writeFileSync(mdFilePath, updated, 'utf8');
          totalFixed += 1;
          continue;
        } catch { /* падаем в issues ниже */ }
      }
      issues.push({
        filePath: mdFilePath,
        line: range.line,
        character: range.character,
        endCharacter: range.endCharacter,
        severity: 'error',
        message: `Не удалось исправить: ${message}`,
        title,
        sectionIndex: currentIndex,
        expectedIndex: prefix,
      });
    } else {
      issues.push({
        filePath: mdFilePath,
        line: range.line,
        character: range.character,
        endCharacter: range.endCharacter,
        severity: 'warning',
        message,
        title,
        sectionIndex: currentIndex,
        expectedIndex: prefix,
      });
    }
  }

  return { issues, totalFixed, allMdFiles };
}

/**
 * @param {string} rootDir
 * @param {{ fix?: boolean, types?: string[] }} [options]
 * @returns {SectionIndexResult}
 */
function lintSectionIndex(rootDir, options) {
  const opts = options || {};
  const fix = opts.fix === true;
  const requested = Array.isArray(opts.types)
    ? opts.types.filter(t => KNOWN_TYPES.includes(t))
    : null;
  const types = requested && requested.length > 0 ? requested : DEFAULT_TYPES;

  if (!rootDir || typeof rootDir !== 'string') {
    return { success: false, reason: 'bad_root', totalIssues: 0, totalFixed: 0, issues: [], allMdFiles: [], roots: [] };
  }

  const roots = findDocsRoots(rootDir);
  if (roots.length === 0) {
    return { success: false, reason: 'no_toc', totalIssues: 0, totalFixed: 0, issues: [], allMdFiles: [], roots: [] };
  }

  /** @type {SectionIndexIssue[]} */
  const allIssues = [];
  const allMdFiles = [];
  let totalFixed = 0;

  for (const root of roots) {
    const r = lintSingleRoot(root, types, fix);
    allIssues.push(...r.issues);
    allMdFiles.push(...r.allMdFiles);
    totalFixed += r.totalFixed;
  }

  // Логируем в консоль (терминал CLI + Output в VS Code), как это делает linter.links.js
  for (const issue of allIssues) {
    const sev = issue.severity === 'error' ? '❌' : '⚠️';
    const rel = path.relative(rootDir, issue.filePath);
    console.log(`   ${sev} ${rel}:${issue.line + 1}:${issue.character + 1} ${issue.message}`);
  }

  return {
    success: true,
    totalIssues: allIssues.length,
    totalFixed,
    issues: allIssues,
    allMdFiles,
    roots,
  };
}

/**
 * Индекс, извлечённый из названия. Пустая строка, если префикса нет.
 * @param {string | undefined} title
 * @returns {string}
 */
function deriveIndexFromTitle(title) {
  return extractIndexPrefix(title) || '';
}

module.exports = {
  lintSectionIndex,
  extractIndexPrefix,
  parseFrontmatter,
  findFieldRange,
  findDocsRoots,
  setSectionIndex,
  deriveIndexFromTitle
};