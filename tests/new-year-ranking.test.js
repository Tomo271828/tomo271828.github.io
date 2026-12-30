import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as miniflare from 'miniflare';

const origin = 'https://tomo271828.github.io';
const answers = { A: '1813', B: '49', C: '4', D: '27', E: '9', total: '2027' };
const token = number => number.toString(16).padStart(64, '0');

test('ranking API with real local D1 transactions', async t => {
    const options = {
        modules: [
            { type: 'ESModule', path: 'index.js', contents: await readFile('worker/new-year-quiz-api/src/index.js', 'utf8') },
            { type: 'ESModule', path: 'answers.js', contents: await readFile('worker/new-year-quiz-api/src/answers.js', 'utf8') },
        ],
        compatibilityDate: '2026-12-01', d1Databases: ['DB'],
        bindings: { ALLOWED_ORIGIN: origin, TURNSTILE_SECRET: 'test-only', TURNSTILE_SITE_KEY: 'test-only', ADMIN_TOKEN: 'test-admin' },
        ratelimits: {
            WRITE_LIMITER: { namespace_id: '202701', simple: { limit: 10, period: 60 } },
            READ_LIMITER: { namespace_id: '202702', simple: { limit: 120, period: 60 } },
        },
        // Only the third-party verification is simulated; storage and Worker execution are real.
        outboundService: async request => {
            assert.equal(new URL(request.url).hostname, 'challenges.cloudflare.com');
            const body = await request.json();
            return new Response(JSON.stringify({ success: ['pass', 'wrong-host', 'wrong-action'].includes(body.response), hostname: body.response === 'wrong-host' ? 'other.example' : 'tomo271828.github.io', action: body.response === 'wrong-action' ? 'other-action' : 'new-year-quiz-2027' }));
        },
    };
    const mf = new miniflare.Miniflare(miniflare.convertV4MiniflareOptions ? miniflare.convertV4MiniflareOptions(options) : options);
    t.after(() => mf.dispose());
    const db = await mf.getD1Database('DB');
    const schema = (await Promise.all(['0001_ranking.sql', '0002_public_ranking.sql'].map(name => readFile(`worker/new-year-quiz-api/migrations/${name}`, 'utf8')))).join('\n');
    for (const statement of schema.split(';').filter(value => value.trim())) await db.prepare(statement).run();
    let sequence = 0;
    async function call(path, body, options = {}) {
        const response = await mf.dispatchFetch(`https://quiz.example/api/${path}`, {
            method: body ? 'POST' : 'GET',
            headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': `test-${sequence++}`, ...options.headers },
            body: body ? JSON.stringify(body) : undefined,
        });
        return { status: response.status, headers: response.headers, data: await response.json() };
    }
    const solve = (number, overrides = {}) => call('solve', { token: token(number), answers, turnstileToken: 'pass', ...overrides });

    await t.test('wrong answers, invalid challenge, origins and malformed requests cannot register', async () => {
        assert.equal((await solve(1, { answers: { ...answers, A: '0' } })).data.correct, false);
        assert.equal((await solve(1, { turnstileToken: 'fail' })).status, 400);
        assert.equal((await solve(1, { turnstileToken: 'wrong-host' })).status, 400);
        assert.equal((await solve(1, { turnstileToken: 'wrong-action' })).status, 400);
        assert.equal((await solve(1, { token: 'short' })).status, 400);
        assert.equal((await call('solve', { token: token(1), answers }, { headers: { Origin: 'https://other.example' } })).status, 403);
        const tooLarge = await call('solve', { token: token(1), padding: 'x'.repeat(9000) });
        assert.equal(tooLarge.status, 413);
        assert.equal((await call('ranking')).data.total, 0);
        assert.deepEqual((await call('me', { token: token(1) })).data, { solver: null });
    });

    await t.test('complete submissions return A–E checks; partial submissions return none and consume no rank', async () => {
        const mixed = await solve(1, { answers: { ...answers, B: '0', D: '0' } });
        assert.deepEqual(mixed.data, { correct: false, checks: { A: true, B: false, C: true, D: false, E: true } });
        const wrongTotal = await solve(1, { answers: { ...answers, total: '0' } });
        assert.deepEqual(wrongTotal.data, { correct: false, checks: { A: true, B: true, C: true, D: true, E: true } });
        assert.deepEqual((await solve(1, { answers: { ...answers, total: '' } })).data, { correct: false });
        assert.deepEqual((await solve(1, { answers: { ...answers, A: '1x' } })).data, { correct: false });
        assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM solvers').first()).count, 0);
        assert.equal((await db.prepare('SELECT last_rank FROM ranking_counter WHERE id = 1').first()).last_rank, 0);
    });

    await t.test('concurrent solves get unique contiguous ranks and retries are idempotent', async () => {
        const results = await Promise.all(Array.from({ length: 20 }, (_, i) => solve(i + 1)));
        assert.ok(results.every(result => result.status === 200 && result.data.correct));
        assert.ok(results.every(result => Object.values(result.data.checks).every(value => value === true)));
        assert.deepEqual(results.map(result => result.data.solver.rank).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1));
        const rank = results[0].data.solver.rank;
        const repeats = await Promise.all(Array.from({ length: 5 }, () => solve(1, { turnstileToken: undefined })));
        assert.ok(repeats.every(result => result.data.solver.rank === rank));
        const sameToken = await Promise.all(Array.from({ length: 5 }, () => solve(21)));
        assert.ok(sameToken.every(result => result.data.solver.rank === 21));
        const ranking = (await call('ranking')).data;
        assert.deepEqual(ranking, { entries: Array.from({ length: 21 }, (_, i) => ({ rank: i + 1, name: '名無しさん' })), total: 21 });
        assert.equal((await solve(1)).data.solver.rank, rank);
        assert.equal((await solve(1)).data.solver.name, 'あなた');
        assert.equal((await db.prepare('SELECT last_rank FROM ranking_counter WHERE id = 1').first()).last_rank, 21);
    });

    await t.test('saved-browser lookup requires its token and never creates a correct submission', async () => {
        const existing = await call('me', { token: token(1) });
        assert.equal(existing.status, 200);
        assert.equal(existing.data.solver.rank, (await solve(1)).data.solver.rank);
        assert.equal(existing.data.solver.name, 'あなた');
        assert.deepEqual((await call('me', { token: token(999), rank: existing.data.solver.rank })).data, { solver: null });
        assert.equal((await call('me', { token: 'invalid' })).status, 400);
        assert.equal((await call('me', { token: token(1) }, { headers: { Origin: 'https://other.example' } })).status, 403);
        assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM solvers').first()).count, 21);
        assert.equal((await db.prepare('SELECT last_rank FROM ranking_counter WHERE id = 1').first()).last_rank, 21);
    });

    await t.test('names require consent and ownership, safe length, and cannot be overwritten', async () => {
        assert.equal((await call('name', { token: token(1), name: 'テスト' })).status, 400);
        assert.equal((await call('name', { token: token(100), name: 'テスト', consent: true })).status, 403);
        assert.equal((await call('name', { token: token(1), name: '<script>alert(1)</script>', consent: true })).status, 400);
        assert.equal((await call('name', { token: token(1), name: 'あ'.repeat(21), consent: true })).status, 400);
        assert.equal((await call('name', { token: token(1), name: 'テスト参加者', consent: true })).status, 200);
        assert.equal((await call('name', { token: token(1), name: 'テスト参加者', consent: true })).status, 200);
        assert.equal((await call('name', { token: token(1), name: '別の名前', consent: true })).status, 409);
        const ranking = (await call('ranking')).data;
        assert.ok(ranking.entries.some(entry => entry.name === 'テスト参加者'));
        assert.ok(ranking.entries.every(entry => Object.keys(entry).sort().join(',') === 'name,rank'));
        assert.equal(ranking.entries.filter(entry => entry.name === '名無しさん').length, 20);
        assert.equal(ranking.entries.length, 21);
        assert.equal(ranking.total, 21);
        assert.equal((await solve(1)).data.solver.named, true);
        assert.equal((await call('me', { token: token(1) })).data.solver.name, 'テスト参加者');
    });

    await t.test('only an administrator can anonymize; moderation prevents re-registration', async () => {
        const rank = (await solve(1)).data.solver.rank;
        assert.equal((await call('admin/anonymize', { rank })).status, 401);
        assert.equal((await call('admin/anonymize', { rank }, { headers: { Authorization: 'Bearer test-admin' } })).status, 200);
        const me = (await solve(1)).data.solver;
        assert.equal(me.name, 'あなた');
        assert.equal(me.moderated, true);
        assert.equal((await call('name', { token: token(1), name: '再登録', consent: true })).status, 403);
        const ranking = (await call('ranking')).data;
        assert.equal(ranking.entries.some(entry => entry.rank === rank), false);
        assert.equal(ranking.entries.length, 20);
        assert.equal(ranking.total, 20);
    });

    await t.test('repeated writes are limited and rankings are capped at 100', async () => {
        const attempts = await Promise.all(Array.from({ length: 15 }, () => call('solve', { token: token(999), answers: {} }, { headers: { 'CF-Connecting-IP': 'same-ip' } })));
        assert.ok(attempts.some(result => result.status === 429));
        for (let i = 22; i <= 125; i++) await db.prepare('INSERT INTO solvers (token_hash, rank, display_name) VALUES (?, ?, ?)').bind(token(i), i, `参加者${i}`).run();
        await db.prepare('UPDATE ranking_counter SET last_rank = 125 WHERE id = 1').run();
        const ranking = (await call('ranking')).data;
        assert.equal(ranking.entries.length, 100);
        assert.equal(ranking.total, 124);
    });

    await t.test('database failures return errors, never a fabricated rank or empty success', async () => {
        await db.prepare('DROP TABLE solvers').run();
        assert.equal((await call('ranking')).status, 503);
        assert.equal((await solve(999)).status, 503);
        assert.equal((await call('me', { token: token(999) })).status, 503);
    });
});
