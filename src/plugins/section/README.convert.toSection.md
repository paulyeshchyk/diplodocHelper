---
title: Module. Convert to section
sectionType: Page
pureTitle: Convert to section
context: section, convert, toSection, toc, yaml, markdown, vscode-ui, pre-processing
---

|               |                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID            | [1.1-XXX](../../%D0%A1%D0%BE%D0%B3%D0%BB%D0%B0%D1%88%D0%B5%D0%BD%D0%B8%D1%8F/index.md#identifikaciya-modulej)                                                      |
| Identifier    | `section.convert.toSection`                                                                                                                                        |
| Name          | Convert to section                                                                                                                                                 |
| Layer         | [vscode-ui](../%D0%A1%D0%BB%D0%BE%D0%B8layer/VsCodeUi/index.md#naznachenie) / [pre-processing](../%D0%A1%D0%BB%D0%BE%D0%B8layer/PreProcessing/index.md#naznachenie) |
| Location      | `src/commands/diplodoc-section.convert.toSection.js`                                                                                                               |
| Entry point   | `ux_section_convert_toSection(uri)`                                                                                                                                |
| Version       | `1.55.0`                                                                                                                                                           |
| Purpose       | Converts a `.md` file (or all `.md` in a folder, recursively) into a Diplodoc section: folder with `index.md`, `index.yaml`, `toc.yaml`; updates the parent `toc.yaml` |

{: .page-legend }

## Purpose

`section.convert.toSection` turns a regular `.md` file into a full Diplodoc section. After the user adds folders to the table of contents via [`content.append`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%94%D0%BE%D0%B1%D0%B0%D0%B2%D0%BB%D0%B5%D0%BD%D0%B8%D0%B5%D0%92%D1%81%D0%BE%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D0%BD%D0%B8%D0%B5/index.md), the parent `toc.yaml` contains entries for individual `.md` files. This module lets the user convert each such file: create a section folder, move the file's content into `index.md`, generate `index.yaml` and `toc.yaml`, update the parent `toc.yaml` entry.

**Conversion of `deepseek.integration-exchange-architecture report.md`:**

Before:
```
parent/
  toc.yaml           ← items: {name: ..., href: "deepseek.integration-exchange-architecture report.md"}
  deepseek.integration-exchange-architecture report.md
```

After:
```
parent/
  toc.yaml           ← items: {name: ..., href: "deepseekintegrationexchangearchitecturereport/index.md", include: ...}
  deepseekintegrationexchangearchitecturereport/
    index.md
    index.yaml
    toc.yaml
```

Folder name: `[a-zA-Z0-9]` only (from basename without extension), length ≤ 200; empty → `section`. `title`/`pureTitle` in `index.md`, `title` in `index.yaml`/`toc.yaml` — **raw** filename (with `.md`). `sectionType` — `Page`.

## Usage

**When to use:** the user has added folders to the table of contents (via `content.append`) and now wants to convert `.md` files into full sections — one at a time or all at once.

**When NOT to use:** the file isn't yet in `toc.yaml` (run `content.append` first); file is not `.md`; you need bulk conversion of dozens of unrelated folders (use a script).

**Typical scenario:** right-click `adr/` in Explorer → **Diplodoc → Convert to section** → all three `.md` files become subfolder-sections, `adr/toc.yaml` is updated, originals are removed.

## How it works

```mermaid
flowchart TB
    CMD["ux_section_convert_toSection(uri)"] --> DETECT["run: file / folder?"]
    DETECT -->|file| ONE["convertFileToSection"]
    DETECT -->|folder| REC["convertFolderRecursive"]
    ONE --> TOC_LOOKUP["findTocEntry(parentDir, filename)"]
    TOC_LOOKUP --> SAN["sanitizeFolderName(filename)"]
    SAN --> MK["mkdir + index.md + index.yaml + toc.yaml"]
    MK --> RM["unlink(original)"]
    RM --> UPD["updateTocEntry"]
    REC --> ONE
    REC --> REC
```

### Phase 1. Validation

`fsPath` from `uri`/`fsPath`. Existence check; file/folder routing.

### Phase 2. `convertFileToSection`

- `sanitizeFolderName(filename)` — `[a-zA-Z0-9]` only from basename without extension; empty → `section`.
- Section folder already exists? → `warn` and skip (leave file untouched).
- `findTocEntry(parentDir, filename)` — look for an entry with `href == filename` in `parentDir/toc.yaml`. Not found → `warn` and skip (so a file without a reference isn't deleted).
- `dryRun` → `info` and return.
- Read the original, `parseFrontMatter` (via `js-yaml`).
- New frontmatter: `...existing, title: filename, pureTitle: filename, sectionType: Page`.
- `mkdirSync(folderPath)`, write `index.md`, `index.yaml` (`{title, href: index.html}`), `toc.yaml` (`{title, href: index.yaml}`).
- `unlinkSync(original)`.

### Phase 3. `updateTocEntry`

In the parent `toc.yaml`, the entry with `href == filename` is rewritten:
```yaml
- name: <original name>
  href: <folderName>/index.md
  include:
    path: <folderName>/toc.yaml
    mode: link
```
Written via `TocYamlWrite` — key order and navigation (`navigation`, `href: index.yaml`) are preserved.

### Phase 4. `convertFolderRecursive`

- First `.md` files of the current folder (except `index.md`, alphabetically) → `convertFileToSection` + `updateTocEntry`.
- Then recurse into subfolders (excluding `.hidden` and `_assets`, alphabetically).
- Newly created section folders are not traversed — they didn't exist at `readdirSync` time.

### Module files

| File                                                       | Responsibility                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------- |
| `src/commands/diplodoc-section.convert.toSection.js`       | `ux_section_convert_toSection` — orchestrator                    |
| `src/plugins/section/section.convert.toSection.module.ts`  | `ModuleDef` (`sectionConvertToSectionModule`)                    |
| `src/plugins/section/section.convert.toSection.js`         | `run`, `convertFileToSection`, `convertFolderRecursive`, ...     |
| `src/plugins/utils/yaml.base.js`                           | `TocYamlParse`, `TocYamlWrite`                                   |

## Modes

### VS Code

| Command                                        | Title               | Where it appears                          |
| ---------------------------------------------- | ------------------- | ----------------------------------------- |
| `diplodoc-helper.section.convert.toSection`    | Convert to section  | Explorer → Diplodoc → Convert to section  |

### CLI

No CLI command.

### Build pipeline

Not part of `docs-build.js`.

## Unit tests

{% include [unit tests](./unittests.md) %}

{% include [unit tests](../../_includes/unittests.legend.md) %}

## Relations

With [`content.append`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%94%D0%BE%D0%B1%D0%B0%D0%B2%D0%BB%D0%B5%D0%BD%D0%B8%D0%B5%D0%92%D1%81%D0%BE%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D0%BD%D0%B8%D0%B5/index.md) — `content.append` adds files/folders to `toc.yaml`, then `section.convert.toSection` turns `.md` files into sections.

With [`section.Create`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%A1%D0%BE%D0%B7%D0%B4%D0%B0%D0%BD%D0%B8%D0%B5%D1%81%D0%B5%D0%BA%D1%86%D0%B8%D0%B8/index.md) — same section structure (`index.md`/`index.yaml`/`toc.yaml`); `section.Create` creates an empty section, while `section.convert.toSection` converts an existing `.md`.

With [`section.Rename`](../%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%D0%9F%D0%B5%D1%80%D0%B5%D0%B8%D0%BC%D0%B5%D0%BD%D0%BE%D0%B2%D0%B0%D0%BD%D0%B8%D0%B5%D1%81%D0%B5%D0%BA%D1%86%D0%B8%D0%B8/index.md) — operates on already-created sections (`DiplodocSectionRefresh`, `DiplodocSectionPatch`).

{% cut "Relations diagram" %}

```mermaid
flowchart TB
    UX["ux_section_convert_toSection"] --> RUN["run"]
    RUN --> CF["convertFileToSection"]
    RUN --> CR["convertFolderRecursive"]
    CR --> CF
    CF --> UPD["updateTocEntry"]
    UPD --> YB["yaml.base.js"]
    UX -.after.-> CA["content.append"]
    UX -.shared structure.-> CS["section.Create"]
    UX -.shared toc work.-> CRn["section.Rename"]
```

{% endcut %}