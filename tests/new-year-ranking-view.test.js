import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankingRows } from '../new-year-quiz-2027/ranking-view.js';

test('only the current unnamed solver appears as あなた, without changing the public list', () => {
    const entries = [{ rank: 1, name: '先着の人' }, { rank: 5, name: '後の人' }];
    const rows = rankingRows(entries, { rank: 3, name: 'あなた', named: false });
    assert.deepEqual(rows, [{ rank: 1, name: '先着の人' }, { rank: 3, name: 'あなた' }, { rank: 5, name: '後の人' }]);
    assert.equal(entries.length, 2);
    assert.deepEqual(rankingRows(entries, null), entries);
});

test('registering a name replaces the personal row without duplicating the public entry', () => {
    assert.deepEqual(rankingRows([{ rank: 3, name: '登録した人' }], { rank: 3, name: '登録した人', named: true }), [{ rank: 3, name: '登録した人' }]);
});

test('anonymous public entries remain 名無しさん while the current solver appears once as あなた', () => {
    const entries = [{ rank: 1, name: '名無しさん' }, { rank: 2, name: '名無しさん' }];
    assert.deepEqual(rankingRows(entries, { rank: 2, name: 'あなた', named: false }), [
        { rank: 1, name: '名無しさん' }, { rank: 2, name: 'あなた' },
    ]);
    assert.equal(entries[1].name, '名無しさん');
});

test('the current solver remains visible beyond the public top 100', () => {
    const rows = rankingRows([{ rank: 1, name: '先着の人' }], { rank: 150, name: 'あなた', named: false });
    assert.deepEqual(rows[1], { rank: 150, name: 'あなた' });
});
