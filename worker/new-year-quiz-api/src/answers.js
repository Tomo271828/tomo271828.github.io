const expected = { A: '1813', B: '49', C: '4', D: '27', E: '9', total: '2027' };

export function answerChecks(answers) {
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)
        || !Object.keys(expected).every(key => typeof answers[key] === 'string' && /^\d+$/.test(answers[key].normalize('NFKC').trim()))) return null;
    return Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(key => [key, answers[key].normalize('NFKC').trim() === expected[key]]));
}

export function correctAnswers(answers) {
    return answers && typeof answers === 'object' && !Array.isArray(answers)
        && Object.entries(expected).every(([key, value]) =>
            typeof answers[key] === 'string' && answers[key].normalize('NFKC').trim() === value);
}

export function cleanName(value) {
    if (typeof value !== 'string') return null;
    const name = value.normalize('NFKC').trim();
    if (!name || [...name].length > 20 || /[<>\p{Cc}\p{Cf}]/u.test(name)) return null;
    return name;
}
