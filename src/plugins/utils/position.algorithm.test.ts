import { describe, expect, it } from '@jest/globals';
const { findInsertPosition, parseIndex, compareParsed } = require('./position.algorithm.js');

describe('parseIndex', () => {
    it('58 → [58]', () => expect(parseIndex('58')).toEqual([58]));
    it('58.1.2 → [58,1,2]', () => expect(parseIndex('58.1.2')).toEqual([58, 1, 2]));
    it('пусто → null', () => expect(parseIndex('')).toBeNull());
    it('нечисло → null', () => expect(parseIndex('foo')).toBeNull());
    it('58a → null', () => expect(parseIndex('58a')).toBeNull());
});

describe('compareParsed', () => {
    it('58 < 58.1', () => expect(compareParsed([58], [58, 1])).toBe(-1));
    it('58.1 < 58.2', () => expect(compareParsed([58, 1], [58, 2])).toBe(-1));
    it('58.1.1 < 58.2', () => expect(compareParsed([58, 1, 1], [58, 2])).toBe(-1));
    it('равны', () => expect(compareParsed([58, 1], [58, 1])).toBe(0));
});

describe('findInsertPosition — сценарии техписа', () => {
    it('было [57,58,59], вставляем 58 → позиция 1', () => {
        const r = findInsertPosition(
            [{ index: '57' }, { index: '58' }, { index: '59' }],
            '58',
        );
        expect(r).toEqual({ position: 1, reason: 'before-match' });
    });

    it('было [57,58,59], вставляем 64 → append', () => {
        const r = findInsertPosition(
            [{ index: '57' }, { index: '58' }, { index: '59' }],
            '64',
        );
        expect(r.reason).toBe('append');
        expect(r.position).toBe(3);
    });

    it('было [57,58,59], вставляем 10 → в начало', () => {
        const r = findInsertPosition(
            [{ index: '57' }, { index: '58' }, { index: '59' }],
            '10',
        );
        expect(r.position).toBe(0);
    });

    it('вставляем 58.1 между 58.0 и 58.2', () => {
        const r = findInsertPosition(
            [{ index: '58.0' }, { index: '58.2' }],
            '58.1',
        );
        expect(r.position).toBe(1);
    });

    it('Page без индекса пропускается', () => {
        const r = findInsertPosition(
            [{ index: '' }, { index: '58' }],
            '57',
        );
        expect(r.position).toBe(1); // перед 58, но после Page
    });

    it('невалидный targetIndex → append + warning', () => {
        const r = findInsertPosition([{ index: '58' }], 'foo');
        expect(r.reason).toBe('invalid');
        expect(r.warning).toMatch(/не является числовым/);
    });

    it('пустой targetIndex → append без warning', () => {
        const r = findInsertPosition([{ index: '58' }], '');
        expect(r.reason).toBe('empty');
        expect(r.warning).toBeUndefined();
    });
});