import * as fsSync from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Html_Escape_Text } from '../../utils/html/Html_Escape_Text.ts';
import { EMPTY_SLUG, isIncludeEmptyForDim, loadLayout } from '../_layout.ts';
import { DOCS_DIR, GENERATED_DIR } from '../_paths.ts';
import { loadFeatureMapConfig } from './feature-map.constants.ts';
import type {
    CatalogDimension,
    CatalogModule,
    CatalogSnapshot,
} from './feature-map.types.ts';

export interface RunEmitFeatureMapOptions {
    /**
     * Корень docs-папки. Переопределяет `DOCS_DIR` из `_paths.js`.
     * Из CLI: `--docs-root=<path>`.
     *
     * Применяется в:
     *   - дефолтном `outPath` (шаблон `outputPathTemplate` относительно него);
     *   - расчёте `docsRootRel` (relative от `catalog.docsRoot`).
     */
    docsDir?: string;

    /**
     * Где искать `catalog.<lang>.json` при отсутствии `--catalog`.
     * Переопределяет `GENERATED_DIR` из `_paths.js`.
     * Из CLI: `--generated-dir=<path>`.
     */
    generatedDir?: string;
}

export interface RunEmitFeatureMapOptions {
    docsDir?: string;
    generatedDir?: string;
}

/**
 * Генератор `feature-map.md` из `catalog.<lang>.json`.
 *
 * @param argv — CLI-флаги: `--lang`, `--catalog`, `--out`, `--config`.
 *
 * Поведение:
 *   - без `--config` — `DEFAULT_FEATURE_MAP_CONFIG` (текущая иерархия
 *     `Модули/`, измерения actor/capability/layer/family);
 *   - с `--config` — shallow merge пользовательского JSON поверх дефолта
 *     (см. `loadFeatureMapConfig`);
 *   - `--docs-project-root` (обрабатывается в prelude `diplodoc-helper-cli.js`)
 *     переопределяет `DOCS_DIR`/`GENERATED_DIR` через `_paths.js`.
 *
 * Ассеты (`feature-map.css`, `feature-map.client.js`) читает НЕ эта функция,
 * а `runGeneration` из `feature-map.injector.ts` — они инжектятся в HTML
 * отдельным шагом. В оригинальном `index.js` они читались, но не использовались.
 */
export async function runEmitFeatureMap(
    argv: string[],
    options: RunEmitFeatureMapOptions = {},
): Promise<void> {
    const parsed = parseArgs(argv);
    const effectiveDocsDir = options.docsDir ?? DOCS_DIR;
    const effectiveGeneratedDir = options.generatedDir ?? GENERATED_DIR;
    const layout = loadLayout(path.join(effectiveDocsDir, '_registry', 'layout.json'));

    // Default config: <docsDir>/_registry/feature-map.config.json,
    // если --config не задан. Иначе — дефолт (back-compat для diplodoc-helper,
    // у которого файла нет и используется DEFAULT_FEATURE_MAP_CONFIG).
    let configPath: string | null = parsed.config;
    if (!configPath) {
        const candidate = path.join(effectiveDocsDir, '_registry', 'feature-map.config.json');
        if (fsSync.existsSync(candidate)) configPath = candidate;
    }
    const cfg = loadFeatureMapConfig(configPath);

    const catalogPath = parsed.catalog
        ? path.resolve(parsed.catalog)
        : path.join(effectiveGeneratedDir, `catalog.${parsed.lang}.json`);
    const catalog: CatalogSnapshot = JSON.parse(await fs.readFile(catalogPath, 'utf8'));

    const outPath = parsed.out
        ? path.resolve(parsed.out)
        : path.join(effectiveDocsDir, interpolate(cfg.outputPathTemplate, { lang: parsed.lang }));
    const outDir = path.dirname(outPath);

    // --- префикс URL: docsRoot относительно DOCS_DIR ---
    const docsRootRel = path.relative(effectiveDocsDir, catalog.docsRoot).replace(/\\/g, '/');

    const esc = (s: unknown): string => (s == null ? '' : Html_Escape_Text.escape(s));

    const hrefOfModule = (dir: string): string =>
        interpolate(cfg.moduleHrefTemplate, {
            docsRootRel,
            dir,
            anchor: cfg.moduleHrefAnchor,
        });

    const hrefOfDim = (dimName: string, slug: string): string | null => {
        const item = catalog.dimensions[dimName]?.items?.[slug];
        if (!item || !item.dir) return null;
        return `/${docsRootRel}/${item.dir}/index.html`;
    };

    // --- все измерения, участвующие в фильтрации/сетке ---
    // Порядок: stripDimensions → row → col. Используется для:
    //   1) data-dims на root `<div data-feature-map data-dims="…">`;
    //   2) ключи data-attrs в chipHtml (только declared dims).
    const allDims: string[] = Array.from(new Set([
        ...cfg.stripDimensions,
        cfg.rowDimension,
        cfg.columnDimension,
    ]));

    // --- поля в CatalogModule, соответствующие измерениям сетки ---
    const rowField = cfg.dimToFieldMap[cfg.rowDimension];
    if (!rowField) {
        throw new Error(
            `[feature-map] config.dimToFieldMap["${cfg.rowDimension}"] is not defined`,
        );
    }
    const columnField = cfg.dimToFieldMap[cfg.columnDimension];
    if (!columnField) {
        throw new Error(
            `[feature-map] config.dimToFieldMap["${cfg.columnDimension}"] is not defined`,
        );
    }

    // --- ячейки: (columnValue × rowValue) → [modules] ---
    const cells = new Map<string, Array<{ dir: string; mod: CatalogModule }>>();
    for (const [dir, mod] of Object.entries(catalog.modules)) {
        const rawCols = Array.isArray(mod[columnField]) ? (mod[columnField] as string[]) : [];
        const rawRows = Array.isArray(mod[rowField]) ? (mod[rowField] as string[]) : [];

        const colValues = rawCols.length > 0
            ? rawCols
            : (isIncludeEmptyForDim(layout, cfg.columnDimension) ? [EMPTY_SLUG] : []);
        const rowValues = rawRows.length > 0
            ? rawRows
            : (isIncludeEmptyForDim(layout, cfg.rowDimension) ? [EMPTY_SLUG] : []);

        for (const c of colValues) {
            for (const r of rowValues) {
                const key = `${c}::${r}`;
                const bucket = cells.get(key) ?? [];
                bucket.push({ dir, mod });
                cells.set(key, bucket);
            }
        }
    }

    // --- chip (карточка модуля) ---    
    const chipHtml = ({ dir, mod }: { dir: string; mod: CatalogModule }): string => {
        // data-attrs: JSON `{ [dim]: string[] }` для всех declared dims,
        // у которых у модуля есть непустые значения.
        // Escaping: HTML-entity для `&<>'` (не `"` — атрибут в `'...'`,
        // JSON.parse в браузере увидит исходный объект после entity-декодирования).
        const dataAttrs: Record<string, string[]> = {};
        for (const dim of allDims) {
            const field = cfg.dimToFieldMap[dim];
            if (!field) continue;
            const raw = mod[field];
            const values = Array.isArray(raw) ? raw : [];
            if (values.length) {
                dataAttrs[dim] = values;
            } else if (isIncludeEmptyForDim(layout, dim)) {
                dataAttrs[dim] = [EMPTY_SLUG];
            }
        }
        const attrsJson = JSON.stringify(dataAttrs)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/'/g, '&#39;');

        // chip label: cfg.chipLabelField (если scalar-строка) → basename(dir).
        // Никогда не полный dir — в глубоких иерархиях карточка нечитаема.
        const rawLabel = mod[cfg.chipLabelField];
        const scalarLabel = typeof rawLabel === 'string' ? rawLabel.trim() : '';

        const pureTitle = typeof mod.pureTitle === 'string' ? mod.pureTitle.trim() : '';
        const label = esc(scalarLabel || pureTitle || path.basename(dir));

        return `<a class="fm-chip" href="${encodeURI(hrefOfModule(dir))}" ` +
            `data-attrs='${attrsJson}' ` +
            `data-module="${esc(dir)}" ` +
            `title="${esc(mod.designation ?? '')}">` +
            `${label}</a>`;
    };

    // --- текст чипа в strip: «голова» режется многоточием, «хвост» остаётся ---
    // Длинная подпись режется в середине: «Представл…данных».
    // Короткая (<= STRIP_SPLIT_MIN_LEN) — без хвоста, режется только с конца.
    const STRIP_TAIL_CHARS = 6;
    const STRIP_SPLIT_MIN_LEN = 12;
    const stripChipTextHtml = (title: string): string => {
        const chars = Array.from(title); // безопасно для суррогатных пар
        const head = chars.length <= STRIP_SPLIT_MIN_LEN
            ? title
            : chars.slice(0, -STRIP_TAIL_CHARS).join('');
        const tail = chars.length <= STRIP_SPLIT_MIN_LEN
            ? ''
            : chars.slice(-STRIP_TAIL_CHARS).join('');
        return `<span class="fm-strip-chip-text">` +
            `<span class="fm-ct-head">${esc(head)}</span>` +
            (tail ? `<span class="fm-ct-tail">${esc(tail)}</span>` : '') +
            `</span>`;
    };

    // --- strip (полоса фильтров над сеткой) ---
    const stripHtml = (
        name: string,
        label: string,
        items: Array<[string, { title: string }]>,
        countMap: Record<string, number>,
    ): string =>
        `<div class="fm-strip" data-strip="${name}">` +
        `<span class="fm-strip-label">${esc(label)}</span>` +
        items.map(([slug, it]) => {
            const href = hrefOfDim(name, slug);
            const title = it.title || slug;
            return `<span class="fm-strip-item">` +
                `<button type="button" class="fm-chip fm-strip-chip" ` +
                `data-strip="${name}" data-value="${esc(slug)}" ` +
                `title="Клик — фильтр по «${esc(title)}»">` +
                `${stripChipTextHtml(title)}<small class="fm-chip-count">${countMap[slug] || 0}</small></button>` +
                (href
                    ? `<a class="fm-strip-link" href="${encodeURI(href)}" target="_blank" rel="noopener" ` +
                    `title="Открыть страницу «${esc(title)}»">→</a>`
                    : '') +
                `</span>`;
        }).join('') +
        `</div>`;

    // --- все strip'ы из cfg.stripDimensions ---
    const stripsMarkup = cfg.stripDimensions
        .map(dim => {
            const field = cfg.dimToFieldMap[dim];
            if (!field) {
                console.warn(
                    `[feature-map] strip dimension "${dim}" has no dimToFieldMap entry — skipped`,
                );
                return '';
            }
            const items = pickUsable(catalog.dimensions[dim], catalog.index[dim]);
            const countMap = countBy(catalog.modules, field);
            if (isIncludeEmptyForDim(layout, dim)) {
                countMap[EMPTY_SLUG] = (catalog.index[dim]?.[EMPTY_SLUG] || []).length;
            }
            const label = cfg.stripLabels[dim] ?? dim;
            return stripHtml(dim, label, items, countMap);
        })
        .filter(Boolean)
        .join('\n');

    // --- сетка: колонки = columnDimension, строки = rowDimension ---
    const colItems = pickUsable(
        catalog.dimensions[cfg.columnDimension],
        catalog.index[cfg.columnDimension],
    );
    const rowItems = pickUsable(
        catalog.dimensions[cfg.rowDimension],
        catalog.index[cfg.rowDimension],
    );

    // Счётчики шапок колонок/строк. При включённом флаге — strict
    // (без пересечений между значениями одного измерения), иначе — как раньше.
    const tableCounter = cfg.useTableDimensionCountsAsUniqValues ? strictCountBy : countBy;

    // Счётчики шапок колонок/строк.
    let colCountMap: Record<string, number> = {};
    let rowCountMap: Record<string, number> = {};

    if (cfg.useTableDimensionCountsAsUniqValues) {
        // Считаем физическое количество чипсов в каждой ячейке
        for (const [key, bucket] of cells.entries()) {
            const [c, r] = key.split('::');
            colCountMap[c] = (colCountMap[c] ?? 0) + bucket.length;
            rowCountMap[r] = (rowCountMap[r] ?? 0) + bucket.length;
        }
    } else {
        // Старое поведение (уникальные модули)
        colCountMap = countBy(catalog.modules, columnField);
        if (isIncludeEmptyForDim(layout, cfg.columnDimension)) {
            colCountMap[EMPTY_SLUG] = (catalog.index[cfg.columnDimension]?.[EMPTY_SLUG] || []).length;
        }
        rowCountMap = countBy(catalog.modules, rowField);
        if (isIncludeEmptyForDim(layout, cfg.rowDimension)) {
            rowCountMap[EMPTY_SLUG] = (catalog.index[cfg.rowDimension]?.[EMPTY_SLUG] || []).length;
        }
    }

    const thead = `<thead><tr><th></th>` +
        colItems.map(([cSlug, cIt]) => {
            const href = hrefOfDim(cfg.columnDimension, cSlug);
            const title = cIt.title || cSlug;
            const count = (colCountMap[cSlug])
            return `<th class="fm-hdr">` +
                `<button type="button" class="fm-hdr-btn" ` +
                `data-strip="${esc(cfg.columnDimension)}" data-value="${esc(cSlug)}" ` +
                `title="Клик — фильтр по «${esc(title)}»">` +
                `${esc(title)} <small class="fm-chip-count">${count}</small></button>` +
                (href
                    ? `<a class="fm-hdr-link" href="${encodeURI(href)}" target="_blank" rel="noopener" ` +
                    `title="Открыть страницу «${esc(title)}»">→</a>`
                    : '') +
                `</th>`;
        }).join('') +
        `</tr></thead>`;

    const tbody = `<tbody>` +
        rowItems.map(([rSlug, rIt]) => {
            const tds = colItems.map(([cSlug]) => {
                const list = cells.get(`${cSlug}::${rSlug}`) ?? [];
                if (!list.length) {
                    return `<td class="is-empty"><div class="fm-cell-content">${esc(cfg.emptyCellSymbol)}</div></td>`;
                }
                return `<td><div class="fm-cell-content">${list.map(chipHtml).join('')}</div></td>`;
            }).join('');

            const href = hrefOfDim(cfg.rowDimension, rSlug);
            const title = rIt.title || rSlug;
            const count = (rowCountMap[rSlug])

            const th =
                `<th class="fm-hdr">` +
                `<button type="button" class="fm-hdr-btn" ` +
                `data-strip="${esc(cfg.rowDimension)}" data-value="${esc(rSlug)}" ` +
                `title="Клик — фильтр по «${esc(title)}»">` +
                `${esc(title)} <small class="fm-chip-count">${count}</small></button>` +
                (href
                    ? `<a class="fm-hdr-link" href="${encodeURI(href)}" target="_blank" rel="noopener" ` +
                    `title="Открыть страницу «${esc(title)}»">→</a>`
                    : '') +
                `</th>`;

            return `<tr>${th}${tds}</tr>`;
        }).join('') +
        `</tbody>`;

    const grid = `<table class="fm-grid" data-modules>${thead}${tbody}</table>`;

    // --- тулбар ---
    const toolbar =
        `<div class="fm-toolbar">` +
        `<span class="fm-counter">${esc(cfg.counterPlaceholder)}</span>` +
        `<button type="button" class="fm-reset-all" disabled>${esc(cfg.resetButtonText)}</button>` +
        `</div>`;

    const uniqCountsAttr = cfg.useTableDimensionCountsAsUniqValues ? ' data-uniq-counts="1"' : '';

    // --- итоговый md ---
    // fixme: move to md-template
    const md = `---
title: ${cfg.title}
sectionType: ${cfg.sectionType}
arm: арм_техписатель
---

# ${cfg.title}

<div data-feature-map data-dims="${esc(allDims.join(','))}"${uniqCountsAttr}>
${stripsMarkup}
${toolbar}
${grid}
</div>
`;

    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(outPath, md, 'utf8');

    console.log(
        `✅ feature-map: ${outPath}\n` +
        `   strips=${cfg.stripDimensions.length}  grid=${rowItems.length}×${colItems.length}`
    );
}

// --- helpers --------------------------------------------------------------

interface RunEmitParsed {
    lang: string;
    catalog: string | null;
    out: string | null;
    config: string | null;
}

function parseArgs(argv: string[]): RunEmitParsed {
    const opts: RunEmitParsed = { lang: 'ru', catalog: null, out: null, config: null };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith('--lang=')) opts.lang = a.slice('--lang='.length);
        else if (a === '--lang') opts.lang = argv[++i];
        else if (a.startsWith('--catalog=')) opts.catalog = a.slice('--catalog='.length);
        else if (a === '--catalog') opts.catalog = argv[++i];
        else if (a.startsWith('--out=')) opts.out = a.slice('--out='.length);
        else if (a === '--out') opts.out = argv[++i];
        else if (a.startsWith('--config=')) opts.config = a.slice('--config='.length);
        else if (a === '--config') opts.config = argv[++i];
    }
    return opts;
}

function interpolate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

function pickUsable(
    dim: CatalogDimension | undefined,
    index: Record<string, string[]> | undefined,
): Array<[string, { title: string }]> {
    if (!dim) return [];
    return Object.entries(dim.items || {})
        .filter(([slug]) =>
            slug === EMPTY_SLUG || ((index ?? {})[slug] || []).length > 0,
        )
        .sort((a, b) => {
            if (a[0] === EMPTY_SLUG) return 1;
            if (b[0] === EMPTY_SLUG) return -1;
            return String(a[1].title || a[0]).localeCompare(String(b[1].title || b[0]), 'ru');
        });
}

function countBy(
    modules: Record<string, CatalogModule>,
    field: string,
): Record<string, number> {
    const out: Record<string, number> = {};
    for (const mod of Object.values(modules)) {
        const vs = mod[field];
        if (!Array.isArray(vs)) continue;
        for (const v of vs) {
            const key = String(v);
            out[key] = (out[key] ?? 0) + 1;
        }
    }
    return out;
}

/**
 * Strict-версия `countBy`: модуль учитывается в счётчике значения `v`
 * измерения `field`, только если в этом измерении у него **ровно одно**
 * значение, и оно равно `v`. Мультизначные модули (например
 * `layers: [ui, cli]`) пропускаются — они «пересекаются» сразу с
 * несколькими метриками одного измерения, и их нельзя честно отнести
 * ни к одной из них.
 *
 * Используется для счётчиков в шапках колонок/строк, когда в конфиге
 * включён флаг `useTableDimensionCountsAsUniqValues`.
 */
function strictCountBy(
    modules: Record<string, CatalogModule>,
    field: string,
): Record<string, number> {
    const out: Record<string, number> = {};
    for (const mod of Object.values(modules)) {
        const vs = mod[field];
        if (!Array.isArray(vs)) continue;
        const uniq = new Set(vs.map(String));
        if (uniq.size !== 1) continue;
        const key = uniq.values().next().value as string;
        out[key] = (out[key] ?? 0) + 1;
    }
    return out;
}

// В index.ts
export function calculateTableCounts(
    cells: Map<string, any[]>,
    catalogModules: Record<string, any>,
    columnField: string,
    rowField: string,
    useUniq: boolean,
    countByFn: (mods: any, field: string) => Record<string, number>,
    layout: any,
    colDim: string,
    rowDim: string,
    EMPTY_SLUG: string,
    isIncludeEmptyForDimFn: (layout: any, dim: string) => boolean,
    catalogIndex: Record<string, Record<string, string[]>>
) {
    let colCountMap: Record<string, number> = {};
    let rowCountMap: Record<string, number> = {};

    if (useUniq) {
        for (const [key, bucket] of cells.entries()) {
            const [c, r] = key.split('::');
            colCountMap[c] = (colCountMap[c] ?? 0) + bucket.length;
            rowCountMap[r] = (rowCountMap[r] ?? 0) + bucket.length;
        }
    } else {
        colCountMap = countByFn(catalogModules, columnField);
        if (isIncludeEmptyForDimFn(layout, colDim)) {
            colCountMap[EMPTY_SLUG] = (catalogIndex[colDim]?.[EMPTY_SLUG] || []).length;
        }
        rowCountMap = countByFn(catalogModules, rowField);
        if (isIncludeEmptyForDimFn(layout, rowDim)) {
            rowCountMap[EMPTY_SLUG] = (catalogIndex[rowDim]?.[EMPTY_SLUG] || []).length;
        }
    }
    return { colCountMap, rowCountMap };
}