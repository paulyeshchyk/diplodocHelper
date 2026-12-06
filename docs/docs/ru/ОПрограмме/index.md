---
title: О Программе
sectionType: Page
pureTitle: О Программе
sectionIndex: ""
---

Актуальная информация о структуре руководства, авторах и ключевых метриках контента.

## Авторы и редакция

- **Автор-составитель:** {{about.author}}
- **Дата запуска проекта:** {{about.start_date}}
- **Дата выпуска текущей версии:**  {{stats.last_update}}
- **git hash:** [{{stats.commit_hash}}](https://ctsteam/ASCON_CTS/GULF_Common/_git/Diplodoc_Helper/commit/{{stats.commit_hash}}/)

---

## Метрики

| Метрика                                                                | Значение                 |
| :--------------------------------------------------------------------- | :----------------------- |
| Статьи (шт.)                                                           | {{stats.total_articles}} |
| Разделы (шт.)                                                          | {{stats.total_sections}} |
| Главы (шт.)                                                            | {{stats.total_chapters}} |
| Ср. размер статьи (байт)                                               | {{stats.avg_size}}       |
| Ср. время чтения статьи (мин.)  <font color="blue"><sup>1</sup></font> | {{stats.reading_time}}   |
| [Контексты (шт.)](../contexts/index.md)                                | {{stats.total_contexts}} |
| [Хелптэги (шт.)](../helptags/index.md)                                 | {{stats.total_tags}}     |

<br/>

<small>
<font color="blue"><sup>1</sup></font> Среднее время чтения рассчитано из расчета ~2500 байт кириллического текста в <a href="bytescounter.html" style="color: inherit !important; text-decoration: none !important; cursor: text !important;">минуту</a>.
</small>

{% include [legend](./page-legend.md) %}
