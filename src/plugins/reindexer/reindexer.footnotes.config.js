// src/plugins/reindexer/reindexer.footnotes.config.js
'use strict';

/**
 * Пути задаются от корня docs (первый сегмент — код языка), как в URL:
 *   '/ru/Дополнительнаяинформация/ГОСТы/index.md'
 * Элемент списка — строка или объект { path, profile }.
 */
module.exports = {
  /**
   * Файлы, которые НЕ обрабатываются вообще (ни как md, ни как yaml).
   * Исключение сильнее включения.
   */
  excludeFiles: [
    '/ru/Дополнительнаяинформация/ГОСТы/index.md',
    '/en/Additional information/Standards/index.md',
  ],

  /**
   * Дополнительные файлы (не md), которые обрабатываются своим адаптером.
   * Адаптер выбирается по расширению (см. reindexer.footnotes.adapters.js),
   * профиль yaml — по имени файла или явно через { path, profile }.
   */
  includeFiles: [
    '/ru/Дополнительнаяинформация/ГОСТы/gosts.yaml',
    '/ru/Дополнительнаяинформация/Списоксокращений/abbreviations.yaml',
    '/ru/Дополнительнаяинформация/Терминыиопределения/terms.yaml',
  ],
};