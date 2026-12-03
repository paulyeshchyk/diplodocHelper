'use strict';

const fs = require('fs');
const path = require('path');
const { collectMdFilesByToc } = require('../utils/toc.order');

const MARKER_START = '<!-- mini-toc-levels:start -->';
const MARKER_END = '<!-- mini-toc-levels:end -->';
const SCRIPT_ID = 'dl-mini-toc-levels-client';

/**
 * @param {string} dir
 * @param {any[]} acc
 */
function collectHtmlFilesFromOutputDir(dir, acc) {
  const result = Array.isArray(acc) ? acc : [];
  if (!fs.existsSync(dir)) return result;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectHtmlFilesFromOutputDir(fullPath, result);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      result.push(fullPath);
    }
  }
  return result;
}

/**
 * @param {string} docsDir
 * @param {string} outputDir
 */
function collectHtmlFiles(docsDir, outputDir) {
  const htmlFiles = [];
  const seen = new Set();

  try {
    const mdFiles = collectMdFilesByToc(docsDir);
    const lastSegment = path.basename(path.resolve(docsDir));
    const langPrefix = /^[a-z]{2}$/i.test(lastSegment) ? lastSegment : '';

    for (const mdPath of mdFiles) {
      const rel = path.relative(docsDir, mdPath).replace(/\.md$/i, '.html');
      const relWithLang = langPrefix ? path.join(langPrefix, rel) : rel;
      const htmlPath = path.join(outputDir, relWithLang);
      if (fs.existsSync(htmlPath) && !seen.has(htmlPath)) {
        seen.add(htmlPath);
        htmlFiles.push(htmlPath);
      }
    }
  } catch {
    // Если toc.yaml недоступен или отличается — перейдём к обходу outputDir
  }

  for (const file of collectHtmlFilesFromOutputDir(outputDir, [])) {
    if (!seen.has(file)) {
      seen.add(file);
      htmlFiles.push(file);
    }
  }

  return htmlFiles;
}

/**
 * Извлекает карту anchorId -> level (2..6) из #diplodoc-state (headings + html).
 * @param {string} html
 * @returns {Record<string, number>}
 */
function extractHeadingLevelsMap(html) {
  /** @type {Record<string, number>} */
  const levelsMap = {};

  const stateMatch = /<script[^>]*id=["']diplodoc-state["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (stateMatch && stateMatch[1]) {
    try {
      const parsed = JSON.parse(stateMatch[1].trim());
      const data = parsed && parsed.data ? parsed.data : null;

      if (data && Array.isArray(data.headings)) {
        const walk = (/** @type {any} */ nodes) => {
          for (const node of nodes) {
            if (!node || typeof node !== 'object') continue;
            if (typeof node.href === 'string' && typeof node.level === 'number') {
              const hashIdx = node.href.indexOf('#');
              if (hashIdx !== -1) {
                const anchorId = node.href.slice(hashIdx + 1).trim();
                if (anchorId && node.level >= 2 && node.level <= 6) {
                  levelsMap[anchorId] = node.level;
                }
              }
            }
            if (Array.isArray(node.items) && node.items.length > 0) {
              walk(node.items);
            }
          }
        };
        walk(data.headings);
      }

      if (data && typeof data.html === 'string') {
        const headingRegex = /<h([2-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi;
        let m;
        while ((m = headingRegex.exec(data.html)) !== null) {
          const level = parseInt(m[1], 10);
          const attrs = m[2] || '';
          const inner = m[3] || '';
          const idMatch = /\bid=["']([^"']+)["']/i.exec(attrs) || /\bid=["']([^"']+)["']/i.exec(inner);
          if (idMatch && idMatch[1] && !levelsMap[idMatch[1]]) {
            levelsMap[idMatch[1]] = level;
          }
        }
      }
    } catch {
      // Игнорируем некорректный JSON в конкретном файле
    }
  }

  return levelsMap;
}

/**
 * Генерирует самодостаточный клиентский скрипт для простановки data-level на .dc-mini-toc__section.
 * @param {Record<string, number>} levelsMap
 */
function buildClientScriptBlock(levelsMap) {
  const serializedMap = JSON.stringify(levelsMap);

  const clientCode = `(function () {
  if (typeof window === 'undefined') return;

  var PREBUILT_LEVELS = ${serializedMap};

  function buildRuntimeLevelsMap() {
    var map = Object.assign({}, PREBUILT_LEVELS);
    var stateData = window.__DATA__ && window.__DATA__.data;
    if (stateData && Array.isArray(stateData.headings)) {
      var walk = function (nodes) {
        for (var i = 0; i < nodes.length; i++) {
          var node = nodes[i];
          if (!node || typeof node !== 'object') continue;
          if (typeof node.href === 'string' && typeof node.level === 'number') {
            var idx = node.href.indexOf('#');
            if (idx !== -1) {
              var anchor = node.href.slice(idx + 1).trim();
              if (anchor && node.level >= 2 && node.level <= 6) {
                map[anchor] = node.level;
              }
            }
          }
          if (Array.isArray(node.items) && node.items.length > 0) {
            walk(node.items);
          }
        }
      };
      walk(stateData.headings);
    }

    // Fallback по реальным заголовкам h2..h6 в DOM статьи
    var headings = document.querySelectorAll('h2[id], h3[id], h4[id], h5[id], h6[id]');
    for (var h = 0; h < headings.length; h++) {
      var el = headings[h];
      var m = /^H([2-6])$/i.exec(el.tagName);
      if (m && el.id && !map[el.id]) {
        map[el.id] = parseInt(m[1], 10);
      }
    }

    return map;
  }

  function applyMiniTocLevels() {
    var tocItems = document.querySelectorAll('.dc-mini-toc__section[data-hash]');
    if (!tocItems.length) return 0;

    var levelsMap = buildRuntimeLevelsMap();
    var updated = 0;

    for (var i = 0; i < tocItems.length; i++) {
      var li = tocItems[i];
      var hash = li.getAttribute('data-hash') || '';
      var idx = hash.indexOf('#');
      if (idx === -1) continue;

      var anchorId = hash.slice(idx + 1).trim();
      var level = levelsMap[anchorId];
      if (level && li.getAttribute('data-level') !== String(level)) {
        li.setAttribute('data-level', String(level));
        updated++;
      }
    }

    return updated;
  }

  applyMiniTocLevels();

  var attempts = 0;
  var timer = setInterval(function () {
    attempts++;
    applyMiniTocLevels();
    if (attempts >= 120) {
      clearInterval(timer);
    }
  }, 250);

  if (typeof MutationObserver !== 'undefined') {
    var startObserver = function () {
      var target = document.body || document.documentElement;
      if (!target) return;
      var observer = new MutationObserver(function () {
        applyMiniTocLevels();
      });
      observer.observe(target, { childList: true, subtree: true });
    };

    if (document.body) {
      startObserver();
    } else {
      document.addEventListener('DOMContentLoaded', startObserver);
    }
  }
})();`;

  return [
    MARKER_START,
    `<script id="${SCRIPT_ID}" type="application/javascript">${clientCode}</script>`,
    MARKER_END,
  ].join('\n');
}

/**
 * Инжектит или обновляет блок скрипта в одном HTML-документе.
 * @param {string} html
 */
function injectMiniTocLevelsIntoHtml(html) {
  if (!html || typeof html !== 'string') {
    return { html, changed: false, headingsCount: 0 };
  }

  const levelsMap = extractHeadingLevelsMap(html);
  const headingsCount = Object.keys(levelsMap).length;
  const block = buildClientScriptBlock(levelsMap);

  let nextHtml;
  const markerRegex = new RegExp(
    `${escapeRegExp(MARKER_START)}[\\s\\S]*?${escapeRegExp(MARKER_END)}`,
    'm',
  );

  if (markerRegex.test(html)) {
    nextHtml = html.replace(markerRegex, block);
  } else if (/<\/body>/i.test(html)) {
    nextHtml = html.replace(/<\/body>/i, `${block}\n</body>`);
  } else {
    nextHtml = `${html}\n${block}\n`;
  }

  return {
    html: nextHtml,
    changed: nextHtml !== html,
    headingsCount,
  };
}

/**
 * @param {string} str
 */
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @param {{ docsDir: string; outputDir: string }} opts
 */
function injectMiniTocLevels({ docsDir, outputDir }) {
  const htmlFiles = collectHtmlFiles(docsDir, outputDir);
  let changed = 0;
  let total = 0;

  for (const file of htmlFiles) {
    try {
      const html = fs.readFileSync(file, 'utf8');
      const res = injectMiniTocLevelsIntoHtml(html);
      total += res.headingsCount;
      if (res.changed) {
        fs.writeFileSync(file, res.html, 'utf8');
        changed++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`❌ [mini-toc-levels] Ошибка в ${file}: ${msg}`);
    }
  }

  return { success: true, total, changed };
}

if (require.main === module) {
  const docsDir = process.argv[2] || './docs';
  const outputDir = process.argv[3] || './build';
  injectMiniTocLevels({ docsDir, outputDir });
} else {
  module.exports = {
    injectMiniTocLevels,
    injectMiniTocLevelsIntoHtml,
    extractHeadingLevelsMap,
    collectHtmlFiles,
    collectHtmlFilesFromOutputDir,
  };
}