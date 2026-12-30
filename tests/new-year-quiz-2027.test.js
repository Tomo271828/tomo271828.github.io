import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctAnswers, answerChecks } from '../worker/new-year-quiz-api/src/answers.js';
import { isComplete } from '../new-year-quiz-2027/quiz.js';

const correct = { A: '1813', B: '49', C: '4', D: '27', E: '9', total: '2027' };

test('all six answers must be correct', () => {
    assert.equal(correctAnswers(correct), true);
    for (const key of Object.keys(correct)) {
        assert.equal(correctAnswers({ ...correct, [key]: '0' }), false, key);
        assert.equal(correctAnswers({ ...correct, [key]: '' }), false, key);
    }
});

test('Japanese full-width digits and surrounding whitespace are accepted', () => {
    assert.equal(correctAnswers({ ...correct, A: '１８１３', total: ' ２０２７ ' }), true);
});

test('a correct total alone does not pass', () => {
    assert.equal(correctAnswers({ total: '2027' }), false);
    assert.equal(correctAnswers({ ...correct, A: '1813x' }), false);
});

test('the browser checks completeness without containing the correct answers', () => {
    assert.equal(isComplete(correct), true);
    assert.equal(isComplete({ ...correct, A: '' }), false);
    assert.equal(isComplete({ ...correct, A: '1813x' }), false);
});

test('per-question checks require every field including the total and never include the total', () => {
    assert.deepEqual(answerChecks({ ...correct, B: '0', D: '0' }), { A: true, B: false, C: true, D: false, E: true });
    assert.deepEqual(answerChecks({ ...correct, total: '0' }), { A: true, B: true, C: true, D: true, E: true });
    assert.deepEqual(answerChecks({ ...correct, A: ' １８１３ ' }), { A: true, B: true, C: true, D: true, E: true });
    for (const key of Object.keys(correct)) {
        assert.equal(answerChecks({ ...correct, [key]: '' }), null);
        assert.equal(answerChecks({ ...correct, [key]: '1x' }), null);
    }
    for (const invalid of [null, undefined, [], {}, '1813']) assert.equal(answerChecks(invalid), null);
});
