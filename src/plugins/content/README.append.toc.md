---
title: Module. Add to table of contents
sectionType: Page
pureTitle: Add to table of contents
context: content, append, toc, yaml, vscode-ui, pre-processing, markdown
---

|               |                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID            | [1.1-XXX](../../%D0%A1%D0%BE%D0%B3%D0%BB%D0%B0%D1%88%D0%B5%D0%BD%D0%B8%D1%8F/index.md#identifikaciya-modulej)                                                      |
| Identifier    | `content.append`                                                                                                                                                   |
| Name          | Add to table of contents                                                                                                                                           |
| Layer         | [vscode-ui](../%D0%A1%D0%BB%D0%BE%D0%B8layer/VsCodeUi/index.md#naznachenie) / [pre-processing](../%D0%A1%D0%BB%D0%BE%D0%B8layer/PreProcessing/index.md#naznachenie) |
| Location      | `src/commands/diplodoc-content.append.js`                                                                                                                          |
| Entry point   | `ux_append_content(uri)`                                                                                                                                           |
| Version       | `1.55.0`                                                                                                                                                           |
| Purpose       | Adds the selected file or folder to the Diplodoc project's `toc.yaml`; if `toc.yaml` is missing, creates it together with `index.yaml` and `index.md`             |

{: .page-legend }

## Purpose

`content.append` is the user-facing command that adds a selected file or folder (picked in Explorer) to a Diplodoc project's table of contents. Right-click a `.md` file or a folder → **Diplodoc → Add to table of contents** → an entry appears in the nearest parent `toc.yaml`. If the parent has no `toc.yaml` yet, it is created together with `index.yaml` and `index.md` (the Diplodoc trio).

For folders, recursion applies: `toc.yaml` is created in the folder and every descendant; freshly created `toc.yaml` files are immediately populated with direct children (`.md` files and subfolders).

Without the module, the same operation would require manual edits of `toc.yaml`, careful `include`/`href` fields, and recursive folder traversal.

## Usage

**When to use:** you need to include a `.md` file or folder in the table of contents; the folder is not yet a proper section (use [`section.convert.toSection`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%9A%D0%BE%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B0%D1%86%D0%B8%D1%8F%D0%92%D1%80%D0%B0%D0%B7%D0%B4%D0%B5%D0%BB/index.md) for that).

**When NOT to use:** the file is not `.md` (a warning is emitted); you want to rebuild the entire project's toc — use `reindexer.directories`.

**Typical scenario:** right-click `adr/` (three `.md` files inside) → **Diplodoc → Add to table of contents** → an entry for `adr` appears in the parent `toc.yaml`, `adr/toc.yaml` gets three entries, and `adr/index.yaml` + `adr/index.md` are created.

## How it works

```mermaid
flowchart TB
    CMD["ux_append_content(uri)"] --> DETECT["run: file / folder?"]
    DETECT -->|file| FILE["handleFile"]
    DETECT -->|folder| FOLDER["handleFolder"]
    FILE --> TRIO["ensureTrioInFolder"]
    FOLDER --> TRIO
    TRIO --> T["toc.yaml / index.yaml / index.md"]
    FILE --> ADD["TocYamlAddItem"]
    FOLDER --> ADD
    FOLDER --> REC["ensureFolderTocRecursive"]
    REC --> TRIO
    REC --> ADD
```

### Phase 1. Input validation

Checks `fsPath` presence and existence; routes to `handleFile` or `handleFolder`.

### Phase 2. `handleFile`

- Verifies `*.md`.
- `ensureTrioInFolder(parentDir, tocPath)`: if the parent's `toc.yaml` is missing — create `toc.yaml` + `index.yaml` + `index.md`.
- `TocYamlAddItem(tocPath, {name: humanize(filename), href: filename})` — dedup by `href`.

### Phase 3. `handleFolder`

- `ensureTrioInFolder(parentDir, tocPath)` — same as above for the parent.
- `TocYamlAddItem(tocPath, {name, href: adr/index.md, include: {path: adr/toc.yaml, mode: link}})`.
- `ensureFolderTocRecursive(folderPath)`:
  1. If `toc.yaml` is missing — create trio (`toc.yaml`, `index.yaml`, `index.md`).
  2. If `toc.yaml` was just created — populate it: `.md` files first (alphabetical), then subfolders (alphabetical). `index.md`/`index.yaml`/`toc.yaml`, `.hidden`, `_assets` are skipped.
  3. Recurse into subfolders (only ones that existed before traversal).

### Phase 4. Write

All YAML operations go through `yaml.base.js` (`js-yaml`):

- `TocYamlEnsureExists`, `TocYamlParse` / `TocYamlWrite`, `TocYamlAddItem`
- `TocYamlMakeFileItem` / `TocYamlMakeFolderItem`
- `FolderIndexYamlCreate` / `FolderIndexMdCreate`

### Module files

| File                                                   | Responsibility                                  |
| ------------------------------------------------------ | ----------------------------------------------- |
| `src/commands/diplodoc-content.append.js`              | `ux_append_content` — orchestrator              |
| `src/plugins/content/append.module.ts`                 | `ModuleDef` (`contentAppendModule`)             |
| `src/plugins/content/append.js`                        | `run` — file/folder routing                     |
| `src/plugins/content/append.toc.js`                    | `humanize`, `ensureFolderTocRecursive`          |
| `src/plugins/utils/yaml.base.js`                       | `TocYamlEnsureExists`, `TocYamlAddItem`, `FolderIndex*` |

## Modes

### VS Code

| Command                              | Title                     | Where it appears                              |
| ------------------------------------ | ------------------------- | --------------------------------------------- |
| `diplodoc-helper.content.append`     | Add to table of contents  | Explorer → Diplodoc → Add to table of contents |

Visible when `resourceScheme == file`, on both files and folders.

### CLI

No CLI command. VS Code only.

### Build pipeline

Not part of `docs-build.js`. Interactive operation.

## Unit tests

{% include [unit tests](./unittests.md) %}

{% include [unit tests](../../_includes/unittests.legend.md) %}

## Relations

With [`section.convert.toSection`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%9A%D0%BE%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B0%D1%86%D0%B8%D1%8F%D0%92%D1%80%D0%B0%D0%B7%D0%B4%D0%B5%D0%BB/index.md) — `content.append` adds a folder/file to `toc.yaml`, and `section.convert.toSection` then converts `.md` files into proper sections.

With [`section.Create`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%A1%D0%BE%D0%B7%D0%B4%D0%B0%D0%BD%D0%B8%D0%B5%D1%81%D0%B5%D0%BA%D1%86%D0%B8%D0%B8/index.md) — shares `yaml.base.js` helpers.

{% cut "Relations diagram" %}

```mermaid
flowchart TB
    UX["ux_append_content"] --> RUN["run"]
    RUN --> FH["handleFile"]
    RUN --> FD["handleFolder"]
    FD --> REC["ensureFolderTocRecursive"]
    FH --> YB["yaml.base.js"]
    FD --> YB
    REC --> YB
    UX -.shared infra.-> CS["section.convert.toSection"]
    UX -.shared infra.-> CR["section.Create"]
```

{% endcut %}