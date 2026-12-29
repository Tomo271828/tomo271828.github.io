// Isolated preview: local D1, test Turnstile key, and a simulated verification service.
// Never deploy this script or use these settings for production.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import * as miniflare from 'miniflare';

const root = new URL('../new-year-quiz-2027/', import.meta.url);
const options = {
    modules: [
        { type: 'ESModule', path: 'index.js', contents: await readFile(new URL('../worker/new-year-quiz-api/src/index.js', import.meta.url), 'utf8') },
        { type: 'ESModule', path: 'answers.js', contents: await readFile(new URL('../worker/new-year-quiz-api/src/answers.js', import.meta.url), 'utf8') },
    ],
    compatibilityDate: '2026-12-01', d1Databases: ['DB'],
    bindings: { ALLOWED_ORIGIN: 'http://127.0.0.1:8766', TURNSTILE_SITE_KEY: '1x00000000000000000000AA', TURNSTILE_SECRET: 'preview', ADMIN_TOKEN: 'preview-admin' },
    ratelimits: {
        WRITE_LIMITER: { namespace_id: '202701', simple: { limit: 100, period: 60 } },
        READ_LIMITER: { namespace_id: '202702', simple: { limit: 120, period: 60 } },
    },
    outboundService: async () => new Response(JSON.stringify({ success: true, hostname: '127.0.0.1', action: 'new-year-quiz-2027' })),
};
const mf = new miniflare.Miniflare(miniflare.convertV4MiniflareOptions ? miniflare.convertV4MiniflareOptions(options) : options);
const db = await mf.getD1Database('DB');
const schema = (await Promise.all(['0001_ranking.sql', '0002_public_ranking.sql'].map(name => readFile(new URL(`../worker/new-year-quiz-api/migrations/${name}`, import.meta.url), 'utf8')))).join('\n');
for (const statement of schema.split(';').filter(value => value.trim())) await db.prepare(statement).run();
const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', jpg: 'image/jpeg', ttf: 'font/ttf' };
const server = createServer(async (request, response) => {
    try {
        const url = new URL(request.url, 'http://127.0.0.1:8766');
        if (url.pathname.startsWith('/api/')) {
            const chunks = [];
            for await (const chunk of request) chunks.push(chunk);
            const result = await mf.dispatchFetch(url, { method: request.method, headers: request.headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
            response.writeHead(result.status, Object.fromEntries(result.headers));
            response.end(Buffer.from(await result.arrayBuffer()));
            return;
        }
        const name = decodeURIComponent(url.pathname).replace(/^\/new-year-quiz-2027\//, '') || 'index.html';
        const file = new URL(name, root);
        if (!file.href.startsWith(root.href) || name.includes('参考資料')) { response.writeHead(404); response.end(); return; }
        let content = await readFile(file);
        if (name === 'ranking.js') content = Buffer.from(content.toString().replace("const API = 'https://new-year-quiz-2027-api.shinchoku-kanri-bot.workers.dev';", "const API = '';"));
        response.writeHead(200, { 'Content-Type': mime[name.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        response.end(content);
    } catch { response.writeHead(404); response.end(); }
});
server.listen(8766, '127.0.0.1', () => console.log('Isolated ranking preview: http://127.0.0.1:8766/new-year-quiz-2027/ (no production writes)'));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { server.close(); await mf.dispose(); process.exit(); });
