import { correctAnswers, answerChecks, cleanName } from './answers.js';

class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new ApiError(status, message); };
const publicSolver = row => row ? { rank: row.rank, name: row.display_name ?? 'あなた', named: row.display_name !== null, moderated: Boolean(row.moderated) } : null;

async function readBody(request) {
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail(415, 'JSON形式で送信してください。');
    const reader = request.body?.getReader();
    if (!reader) fail(400, '入力内容がありません。');
    let text = '', size = 0;
    const decoder = new TextDecoder();
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 8192) { await reader.cancel(); fail(413, '入力内容が大きすぎます。'); }
        text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    try {
        const body = JSON.parse(text);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
        return body;
    } catch { fail(400, '入力形式を確認してください。'); }
}

async function tokenHash(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) fail(400, 'ブラウザーの参加情報を確認してください。');
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function verifyTurnstile(token, env) {
    if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) fail(503, '受付の設定を確認中です。しばらくしてからお試しください。');
    if (typeof token !== 'string' || !token || token.length > 2048) fail(400, '投稿確認を完了してください。');
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token }),
        signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) fail(503, '投稿確認サービスに接続できません。');
    const result = await response.json();
    if (!result.success || result.hostname !== new URL(env.ALLOWED_ORIGIN).hostname || result.action !== 'new-year-quiz-2027') {
        fail(400, '投稿確認の有効期限が切れたか、確認できませんでした。もう一度お試しください。');
    }
}

export default {
    async fetch(request, env) {
        const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff' };
        const origin = request.headers.get('Origin');
        if (origin === env.ALLOWED_ORIGIN) headers['Access-Control-Allow-Origin'] = origin;
        const reply = (value, status = 200) => new Response(JSON.stringify(value), { status, headers });
        try {
            const path = new URL(request.url).pathname;
            if (request.method === 'OPTIONS') {
                if (origin !== env.ALLOWED_ORIGIN) fail(403, 'このページからは送信できません。');
                headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
                headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
                headers['Access-Control-Max-Age'] = '600';
                return new Response(null, { status: 204, headers });
            }
            const isAdmin = path === '/api/admin/anonymize';
            if (request.method !== 'GET' && !isAdmin && origin !== env.ALLOWED_ORIGIN) fail(403, 'このページからは送信できません。');
            const limiter = request.method === 'GET' ? env.READ_LIMITER : env.WRITE_LIMITER;
            if (!limiter || !(await limiter.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })).success) {
                headers['Retry-After'] = '60';
                fail(429, '送信回数が多くなっています。1分ほど待ってからお試しください。');
            }
            if (path === '/api/config' && request.method === 'GET') return reply({ siteKey: env.TURNSTILE_SITE_KEY ?? '' });
            if (path === '/api/ranking' && request.method === 'GET') {
                const rows = await env.DB.prepare('SELECT rank, display_name FROM solvers WHERE display_name IS NOT NULL AND moderated = 0 ORDER BY rank LIMIT 100').all();
                const total = await env.DB.prepare('SELECT COUNT(*) AS count FROM solvers WHERE display_name IS NOT NULL AND moderated = 0').first();
                return reply({ entries: rows.results.map(row => ({ rank: row.rank, name: row.display_name })), total: total.count });
            }
            if (request.method !== 'POST' || !['/api/solve', '/api/me', '/api/name', '/api/admin/anonymize'].includes(path)) fail(404, 'ページが見つかりません。');
            if (isAdmin && (!env.ADMIN_TOKEN || request.headers.get('Authorization') !== `Bearer ${env.ADMIN_TOKEN}`)) fail(401, '管理者認証が必要です。');
            const body = await readBody(request);
            if (isAdmin) {
                if (!Number.isSafeInteger(body.rank) || body.rank < 1) fail(400, '順位を指定してください。');
                const result = await env.DB.prepare('UPDATE solvers SET display_name = NULL, moderated = 1 WHERE rank = ?').bind(body.rank).run();
                if (!result.meta.changes) fail(404, '指定された順位はありません。');
                return reply({ ok: true });
            }
            const hash = await tokenHash(body.token);
            const find = () => env.DB.prepare('SELECT rank, display_name, moderated FROM solvers WHERE token_hash = ?').bind(hash).first();
            if (path === '/api/me') return reply({ solver: publicSolver(await find()) });
            if (path === '/api/name') {
                if (body.consent !== true) fail(400, 'お名前の公開への同意が必要です。');
                const name = cleanName(body.name);
                if (!name) fail(400, '名前は20文字以内で入力してください。改行・制御文字・山括弧は使えません。');
                await env.DB.prepare('UPDATE solvers SET display_name = ? WHERE token_hash = ? AND moderated = 0 AND display_name IS NULL').bind(name, hash).run();
                const row = await find();
                if (!row) fail(403, '正解後に名前を登録してください。');
                if (row.moderated) fail(403, 'この登録は管理者によって匿名化されています。');
                if (row.display_name !== name) fail(409, 'お名前はすでに登録されています。');
                return reply({ solver: publicSolver(row) });
            }
            const checks = answerChecks(body.answers);
            if (!correctAnswers(body.answers)) return reply({ correct: false, ...(checks ? { checks } : {}) });
            const existing = await find();
            if (existing) return reply({ correct: true, checks, solver: publicSolver(existing) });
            await verifyTurnstile(body.turnstileToken, env);
            // Both operations commit atomically. Retries with the same token never consume another rank.
            await env.DB.batch([
                env.DB.prepare('UPDATE ranking_counter SET last_rank = last_rank + 1 WHERE id = 1 AND NOT EXISTS (SELECT 1 FROM solvers WHERE token_hash = ?)').bind(hash),
                env.DB.prepare('INSERT INTO solvers (token_hash, rank) SELECT ?, last_rank FROM ranking_counter WHERE id = 1 ON CONFLICT(token_hash) DO NOTHING').bind(hash),
            ]);
            return reply({ correct: true, checks, solver: publicSolver(await find()) });
        } catch (error) {
            return reply({ error: error instanceof ApiError ? error.message : '通信または保存に失敗しました。もう一度お試しください。' }, error instanceof ApiError ? error.status : 503);
        }
    },
};
