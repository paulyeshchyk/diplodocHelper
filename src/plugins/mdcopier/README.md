---
title: Module. MD Copier (external Markdown materialization)
sectionType: Page
pureTitle: MD Copier
context: mdcopier, pre-processing, docs-pipeline, toc, yfm-include
capability: content-and-structure
family: fam-content
layer: pre-processing
ID_Type: 1
Идентификатор: 'mdcopier'
designation: 'Copies external MD (and YFM includes) into the docs tree and merges Registry toc.yaml entries'
folder: 'plugins/mdcopier/'
entrypoint: 'run(opts) (mdcopier.js)'
role: 'Content / structure'
version: '1.0.0'
---

{% include [legend](./page-legend.md) %}

The `mdcopier` module copies Markdown files that live **outside** the
Diplodoc/YFM project tree into `docs/<lang>/…`, keeps related
`{% include %}` files, and optionally updates `toc.yaml`.

---

## What it is

**Problem:** Diplodoc does not load content from folders outside the
documentation tree. Relative paths in `toc.yaml` that point “outside”
do not bring those files into the build.

**Solution:** in the `pre` phase, copy the required `.md` files (and their
YFM includes) to destinations under docs and register them in the
Registry table of contents.

Typical destination: `docs/ru/Модули/Registry/ModuleNN/index.md`.

---

## Why (without the module vs with it)

| Task | Without `mdcopier` | With `mdcopier` |
| ---- | ------------------ | --------------- |
| Ship a plugin README from `src/plugins/…` into docs | Manual copy on every change | One `source` / `destination` in YAML |
| Bring along `{% include %}` next to the README | Manually find and copy includes, keep relative paths | Recursive mirror copy |
| Register the page in Registry toc | Hand-edit a large `toc.yaml`, remember `include.mode: link` | Merge by `href`: append if missing |
| Avoid breaking hand-tuned toc entries | Risk of duplicates and overwritten `name` | Case-insensitive href match; `updateName: false` by default |
| Repeatable CI/pipeline | Ad-hoc scripts per person | Same `pre` module in `plugins.config` |

Editors describe **what** to copy once; the pipeline materializes files
and updates the TOC carefully.

---

## Purpose

- Materialize external MD into docs before Diplodoc runs.
- Copy local YFM includes **without rewriting** include text in MD.
- Create or merge `toc.yaml` (and optional `ModuleNN/toc.yaml`).
- Warn when a source or include is missing (without necessarily failing
  the whole pipeline).

**Use when:** module docs live next to code (`src/plugins/…/README.md`)
and YFM needs a page under Registry (or another docs section).

**Avoid when:** the file already lives only under docs — copying would
create a second source of truth.

---

## How it works

```mermaid
flowchart TB
    subgraph cfg[Configuration]
        PC["plugins.config.yaml<br/>module: mdcopier"]
        MC["config/mdcopier.config.yaml<br/>groups / toc"]
    end
    subgraph pre[Pre-processing]
        LOAD["loadConfig + resolveBaseDir"]
        RES["resolve source → abs"]
        COPY["copy MD + YFM includes"]
        TOC["merge / create toc.yaml"]
    end
    subgraph tree[Docs tree]
        DEST["docs/…/Registry/ModuleNN/index.md"]
        INC["mirrored includes"]
        RTOC["Registry/toc.yaml"]
        MTOC["ModuleNN/toc.yaml"]
    end
    subgraph build[Build]
        DIP["Diplodoc / YFM build"]
    end

    PC --> LOAD
    MC --> LOAD
    LOAD --> RES
    RES --> COPY
    COPY --> DEST
    COPY --> INC
    COPY --> TOC
    TOC --> RTOC
    TOC --> MTOC
    DEST --> DIP
    RTOC --> DIP
```

1. **Config.** `mdcopier.config.yaml` (often under `docs/config/`). Paths
   `source` / `destination` / `toc.path` are relative to **baseDir**:
   parent of `config/` when the file lives in `…/config/` (same level as
   `plugins.config.yaml`), or an explicit `baseDir`.
2. **Resolve.** Each item: source → absolute path; missing → `warn`, skip.
3. **Copy.** Write destination; parse YFM `{% include %}`; copy includes
   with the same relative layout under destination.
4. **Toc.** `href` from the toc directory to destination; `name` from
   `item.title` → frontmatter (`pureTitle`, `title`, …) → sanitized
   basename; merge into existing toc without href duplicates.

---

## Configuration

### Example `mdcopier.config.yaml`

```yaml
wipeDestination: false

toc:
  path: docs/ru/Модули/Registry/toc.yaml
  title: Registry
  titleFields: [pureTitle, title]
  writeModuleToc: true
  updateName: false

groups:
  - title: Feature Map
    items:
      - source: ../src/plugins/docs-registry/emit-feature-map/README.md
        destination: docs/ru/Модули/Registry/Module17/index.md
        # title: Feature Map  # optional override
```

| Field | Meaning |
| ----- | ------- |
| `baseDir` | Root for relative paths; default parent of `config/` |
| `wipeDestination` | Remove destination parent dirs **before** copy (not the parent toc) |
| `toc.path` | Registry (or other) `toc.yaml` to merge/create |
| `toc.titleFields` | Frontmatter keys for `name` (priority order) |
| `toc.writeModuleToc` | Write `ModuleNN/toc.yaml` + `include.mode: link` |
| `toc.updateName` | Refresh `name` when href already exists (default: false) |
| `groups[].items[].source` | Relative path or `{ relativePath }` |
| `groups[].items[].destination` | Copy target (from baseDir) |
| `groups[].items[].title` | Explicit toc `name` |

### Pipeline wiring

```yaml
# plugins.config.yaml — stages.pre
- module: mdcopier
  # options:
  #   config: ./config/mdcopier.config.yaml
```

`defaultOrder: 10` — early in `pre`, before generators that need the
copied files.

---

## CLI

Standard `ModuleDef` on phase `pre`. Run via the helper CLI / pipeline:

```bash
# As part of pre (preferred)
node ./plugins/diplodoc-helper-cli.js run --stage=pre

# Single module (if the runner supports it)
node ./plugins/diplodoc-helper-cli.js mdcopier \
  --config=./docs/config/mdcopier.config.yaml

# Dry run
node ./plugins/diplodoc-helper-cli.js mdcopier \
  --config=./docs/config/mdcopier.config.yaml \
  --dryRun
```

| Argument / option | Required | Default | Description |
| ----------------- | -------- | ------- | ----------- |
| `--config` | no | search `mdcopier.config.yaml` / `config/mdcopier.config.yaml` | Config path |
| `dryRun` (common) | no | `false` | Log only; no write |

Logger prefix: `[mdcopier]`. Missing source/include → `warn`.

---

## Includes (YFM)

Supported forms:

```markdown
{% include [label](./parts/note.md) %}
{% include "./parts/note.md" %}
{% include './parts/note.md' %}
{% include ../shared/x.md %}
```

- `http(s)` and other URIs are skipped with a warning.
- Include **text** in MD is left unchanged; only files on disk are mirrored.
- Recursion with cycle protection (`visited`).

---

## Toc entry shape

After a successful copy, the parent toc gains (if href is new), e.g.:

```yaml
title: Registry
href: index.yaml
items:
  # … existing …
  - name: Feature Map
    href: Module17/index.md
    include:
      path: Module17/toc.yaml
      mode: link
```

And `Module17/toc.yaml`:

```yaml
title: Feature Map
href: index.md
```

`name` comes from the copied file’s frontmatter, e.g. `pureTitle: Feature Map`
when `titleFields: [pureTitle, title]`.

---

## Module layout

```mermaid
flowchart LR
    subgraph mdcopier[src/plugins/mdcopier]
        MOD["mdcopier.module.ts<br/>ModuleDef"]
        RUN["mdcopier.js<br/>orchestrator"]
        CFG["mdcopier.config.js<br/>load / baseDir"]
        CPY["mdcopier.copy.js<br/>copy + include"]
        TOC["mdcopier.toc.js<br/>merge toc"]
        TYP["mdcopier.types.ts"]
    end
    YAML["mdcopier.config.yaml"]
    MOD --> RUN
    RUN --> CFG
    RUN --> CPY
    RUN --> TOC
    CFG --> YAML
```

| File | Responsibility |
| ---- | -------------- |
| `mdcopier.module.ts` | CLI metadata: `pre`, order `10`, `--config` |
| `mdcopier.js` | `run(opts)`: resolve → copy → toc |
| `mdcopier.config.js` | Config discovery, `resolveBaseDir`, item normalize |
| `mdcopier.copy.js` | Copy, YFM include extract, wipeDestination |
| `mdcopier.toc.js` | Frontmatter name, toc merge, module toc |
| `mdcopier.types.ts` | Config and result contracts |

---

## Lifecycle of one item

```mermaid
sequenceDiagram
    participant C as Config
    participant R as run()
    participant K as copyItems
    participant T as writeToc
    participant FS as Filesystem

    C->>R: groups[].items[]
    R->>R: resolveSourcePath(baseDir)
    alt source missing
        R-->>R: warn, skip
    else ok
        R->>K: sourceAbs, destinationAbs
        K->>FS: copyFile MD
        K->>K: extractYfmIncludePaths
        loop each include
            K->>FS: mirror copy / recurse
        end
        R->>T: resolved[]
        T->>FS: read existing toc?
        alt href exists
            T-->>T: skip or updateName
        else
            T->>FS: append item + module toc
        end
    end
```

---

## Limitations

1. **Two sources of truth.** Edits only under docs drift from `src/…`
   until `mdcopier` runs again.
2. **`uri:` / `file://` sources** are not supported yet (warn).
3. **YFM includes only** in the current version.
4. **`groups[].title`** is not emitted as a toc section — flat list like
   Registry.
5. **Path casing.** Href compare is case-insensitive; on disk the path
   follows `destination` (watch `Module17` on case-sensitive FS).
6. **`wipeDestination: true`** deletes destination parents — do not enable
   blindly on shared folders.

---

## Troubleshooting

| Symptom | Check |
| ------- | ----- |
| Destination under `…/config/docs/…` | baseDir: keep config in `…/config/`, or set `baseDir: ..` |
| Source not found | Paths are from **baseDir** (`docs/`), not from `config/` |
| Include not copied | YFM syntax; path relative to source MD; see warn logs |
| Duplicate toc rows | Odd href variants; normalize should collapse them |
| Odd `name` | Missing frontmatter / item title; set `titleFields` or `title` |
| No toc written | Empty `toc.path` or dryRun |

---

## See also

- Config: `docs/config/mdcopier.config.yaml` (or `--config`)
- Pipeline: `plugins.config.yaml` → `stages.pre` → `mdcopier`
- Registry neighbours: `docs-registry/*`, pages under
  `docs/ru/Модули/Registry/`
