import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswers } from '../new-year-quiz-2027/quiz.js';

const correct = { A: '1813', B: '49', C: '4', D: '27', E: '9', total: '2027' };

test('all six answers must be correct', () => {
    assert.equal(checkAnswers(correct), 'correct');
    for (const key of Object.keys(correct)) {
        assert.equal(checkAnswers({ ...correct, [key]: '0' }), 'incorrect', key);
        assert.equal(checkAnswers({ ...correct, [key]: '' }), 'incomplete', key);
    }
});

test('Japanese full-width digits and surrounding whitespace are accepted', () => {
    assert.equal(checkAnswers({ ...correct, A: '１８１３', total: ' ２０２７ ' }), 'correct');
});

test('a correct total alone does not pass', () => {
    assert.equal(checkAnswers({ total: '2027' }), 'incomplete');
    assert.equal(checkAnswers({ ...correct, A: '1813x' }), 'incorrect');
});
