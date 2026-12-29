export function normalizeAnswer(value) {
    return String(value ?? '').normalize('NFKC').trim();
}

export function isComplete(answers) {
    return ['A', 'B', 'C', 'D', 'E', 'total'].every(key => /^\d+$/.test(normalizeAnswer(answers[key])));
}
