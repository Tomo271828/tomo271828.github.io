import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctAnswers } from '../worker/new-year-quiz-api/src/answers.js';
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
