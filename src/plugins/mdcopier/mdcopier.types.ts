/**
 * Типы модуля `mdcopier`.
 *
 * Конфиг: обычно docs/config/mdcopier.config.yaml
 * Пути source/destination/toc — относительно baseDir (см. resolveBaseDir).
 */

/** Источник: строка = relative path; объект — расширение (uri). */
export type MdcopierSource =
  | string
  | {
    relativePath?: string;
    /** file://… — пока не поддерживается */
    uri?: string;
  };

export interface MdcopierItem {
  /** Путь к MD относительно baseDir (или объект source). */
  source: MdcopierSource;
  /**
   * Куда положить копию, относительно baseDir.
   * Пример: docs/ru/Модули/Registry/Module17/index.md
   */
  destination: string;
  /** Title для toc name; иначе frontmatter / basename. */
  title?: string;
}

export interface MdcopierGroup {
  /** Заголовок группы в конфиге (пока не пишется в toc как секция). */
  title: string;
  items: MdcopierItem[];
}

export interface MdcopierTocOptions {
  /**
   * Путь к toc.yaml Registry (merge или create).
   * Относительно baseDir.
   * Пример: docs/ru/Модули/Registry/toc.yaml
   */
  path: string;
  /** title корня toc (если файла ещё нет) */
  title?: string;
  /**
   * Поля frontmatter для `name` (по приоритету).
   * Default: pureTitle, title
   */
  titleFields?: string[];
  /**
   * Писать ModuleXX/toc.yaml рядом с destination и
   * include: { path, mode: link } в родительский toc.
   * Default: true
   */
  writeModuleToc?: boolean;
  /**
   * Если href уже есть — обновить name из MD/config.
   * Default: false (не затирать ручные правки).
   */
  updateName?: boolean;
}

export interface MdcopierConfig {
  /**
   * Корень relative-путей.
   * YAML: относительно каталога mdcopier.config.yaml.
   * Default: родитель config/, если конфиг в …/config/.
   */
  baseDir?: string;
  /**
   * Перед копированием удалить parent-папки destination items
   * (не весь Registry и не toc.yaml родителя).
   */
  wipeDestination?: boolean;
  toc?: MdcopierTocOptions;
  groups: MdcopierGroup[];
}

/** Нормализованный item после resolve source → abs path. */
export interface ResolvedItem {
  groupTitle: string;
  sourceAbs: string;
  destinationAbs: string;
  /** destination относительно baseDir */
  destinationRel: string;
  title?: string;
}

export interface MdcopierRunResult {
  copied: string[];
  includesCopied: string[];
  missing: string[];
  tocPath?: string;
  tocAdded?: number;
  tocUpdated?: number;
}
