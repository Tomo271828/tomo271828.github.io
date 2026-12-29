const expected = { A: '1813', B: '49', C: '4', D: '27', E: '9', total: '2027' };

export function normalizeAnswer(value) {
    return String(value ?? '').normalize('NFKC').trim();
}

export function checkAnswers(answers) {
    const entries = Object.entries(expected);
    if (entries.some(([key]) => normalizeAnswer(answers[key]) === '')) return 'incomplete';
    return entries.every(([key, value]) => normalizeAnswer(answers[key]) === value) ? 'correct' : 'incorrect';
}
