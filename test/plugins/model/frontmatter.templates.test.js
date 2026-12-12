const frontmatter_templates = require('../../../src/plugins/model/frontmatter.templates');

describe('frontmatter.templates', () => {
    test('TEMPLATE_FINAL_TITLE should be defined', () => {
        expect(frontmatter_templates.TEMPLATE_FINAL_TITLE).toBeDefined();
    });
    test.todo('TEMPLATE_FINAL_TITLE should work correctly');
    test('TEMPLATE_INDEX_MD should be defined', () => {
        expect(frontmatter_templates.TEMPLATE_INDEX_MD).toBeDefined();
    });
    test.todo('TEMPLATE_INDEX_MD should work correctly');
    test('TEMPLATE_INDEX_YAML should be defined', () => {
        expect(frontmatter_templates.TEMPLATE_INDEX_YAML).toBeDefined();
    });
    test.todo('TEMPLATE_INDEX_YAML should work correctly');
    test('TEMPLATE_TOC_YAML should be defined', () => {
        expect(frontmatter_templates.TEMPLATE_TOC_YAML).toBeDefined();
    });
    test.todo('TEMPLATE_TOC_YAML should work correctly');
    test('TEMPLATE_PARENT_TOC_YAML should be defined', () => {
        expect(frontmatter_templates.TEMPLATE_PARENT_TOC_YAML).toBeDefined();
    });
    test.todo('TEMPLATE_PARENT_TOC_YAML should work correctly');
    test('TEMPLATE_FOLDER_NAME should be defined', () => {
        expect(frontmatter_templates.TEMPLATE_FOLDER_NAME).toBeDefined();
    });
    test.todo('TEMPLATE_FOLDER_NAME should work correctly');
});

describe('TEMPLATE_FOLDER_NAME — стабильность', () => {
    it('Chapter 3 "C" → детерминированное имя', () => {
        const name = frontmatter_templates.TEMPLATE_FOLDER_NAME({ name: 'Chapter', value: 'Глава', label: '', description: '' }, 'C', '3');
        expect(name).toMatch(/^[a-zA-Z0-9._-]+$/);
        expect(name).toBe(frontmatter_templates.TEMPLATE_FOLDER_NAME({ name: 'Chapter', value: 'Глава', label: '', description: '' }, 'C', '3'));
    });
});