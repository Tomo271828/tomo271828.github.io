export function rankingRows(entries, solver) {
    const rows = entries.filter(entry => entry.rank !== solver?.rank);
    if (solver) rows.push({ rank: solver.rank, name: solver.named ? solver.name : 'あなた' });
    return rows.sort((a, b) => a.rank - b.rank);
}
