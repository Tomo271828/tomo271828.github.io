import { isComplete } from './quiz.js?v=ranking-1';

const API = 'https://new-year-quiz-2027-api.shinchoku-kanri-bot.workers.dev';
const STORAGE_KEY = 'new-year-quiz-2027-participant';

function participantToken() {
    try {
        let token = localStorage.getItem(STORAGE_KEY);
        if (!/^[a-f0-9]{64}$/.test(token ?? '')) {
            token = [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('');
            localStorage.setItem(STORAGE_KEY, token);
        }
        return token;
    } catch { throw new Error('参加情報を保存できません。ブラウザーのサイトデータ保存を許可してからお試しください。'); }
}

async function api(path, body) {
    const response = await fetch(`${API}/api/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '通信に失敗しました。しばらくしてからお試しください。');
    return result;
}

let widgetId, challenge, turnstileLoading;
function loadTurnstile() {
    if (turnstileLoading) return turnstileLoading;
    turnstileLoading = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = resolve;
        script.onerror = () => { script.remove(); turnstileLoading = null; reject(new Error('投稿確認を読み込めません。接続を確認して再試行してください。')); };
        document.head.append(script);
    });
    return turnstileLoading;
}

async function challengeToken() {
    const config = await api('config');
    if (!config.siteKey) throw new Error('ただいま受付を準備中です。');
    await loadTurnstile();
    if (widgetId === undefined) {
        widgetId = window.turnstile.render('#turnstile', {
            sitekey: config.siteKey, action: 'new-year-quiz-2027', execution: 'execute', appearance: 'interaction-only', size: 'flexible',
            callback: token => challenge?.resolve(token),
            'error-callback': () => { challenge?.reject(new Error('投稿確認に失敗しました。もう一度お試しください。')); return true; },
            'expired-callback': () => challenge?.reject(new Error('投稿確認の有効期限が切れました。再試行してください。')),
            'timeout-callback': () => challenge?.reject(new Error('投稿確認がタイムアウトしました。再試行してください。')),
        });
    } else window.turnstile.reset(widgetId);
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('投稿確認に時間がかかっています。もう一度お試しください。')), 120000);
        challenge = {
            resolve: token => { clearTimeout(timeout); resolve(token); },
            reject: error => { clearTimeout(timeout); reject(error); },
        };
        window.turnstile.execute(widgetId);
    }).finally(() => { challenge = null; });
}

export function setupRanking() {
    const form = document.querySelector('#answer-form');
    const message = document.querySelector('#answer-message');
    const success = document.querySelector('#success-dialog');
    const submit = document.querySelector('.submit-answer');
    const nameForm = document.querySelector('#name-form');
    const nameMessage = document.querySelector('#name-message');
    const nameButton = document.querySelector('#open-name-form');
    const closeButton = document.querySelector('#close-success');
    const resultButton = document.querySelector('#show-result');
    let solver = null, sending = false, savingName = false;

    function applySolver(value) {
        solver = value;
        resultButton.hidden = !solver;
        if (!solver) return;
        document.querySelector('#your-rank').textContent = `あなたは ${solver.rank} 番目に正解しました`;
        nameButton.hidden = solver.named || solver.moderated;
        closeButton.textContent = solver.named || solver.moderated ? '閉じる' : '名を刻まないで閉じる';
        nameForm.hidden = true;
        nameMessage.textContent = solver.moderated ? 'この登録は管理者によって匿名化されています。' : solver.named ? `登録名：${solver.name}` : '';
    }

    async function refreshRanking() {
        const status = document.querySelector('#ranking-status');
        const button = document.querySelector('#refresh-ranking');
        button.disabled = true;
        status.textContent = 'ランキングを読み込み中…';
        try {
            const result = await api('ranking');
            const list = document.querySelector('#ranking-list');
            list.replaceChildren();
            for (const entry of result.entries) {
                const item = document.createElement('li');
                item.textContent = `${entry.rank}位　${entry.name}`;
                if (entry.rank === solver?.rank) item.setAttribute('aria-current', 'true');
                list.append(item);
            }
            status.textContent = `正解者 ${result.total} 人${result.total > 100 ? '（上位100人を表示）' : ''}`;
        } catch (error) { status.textContent = error.message; }
        finally { button.disabled = false; }
    }

    function openResult() {
        if (!solver) return;
        applySolver(solver);
        success.showModal();
        document.body.style.overflow = 'hidden';
        document.querySelector('#success-title').focus();
        void refreshRanking();
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sending) return;
        const answers = Object.fromEntries(new FormData(form));
        if (!isComplete(answers)) {
            message.textContent = 'A〜Eと全体の回答をすべて数字で入力してください。';
            const missing = [...form.querySelectorAll('input')].find(input => !/^\d+$/.test(input.value));
            missing?.setAttribute('aria-invalid', 'true');
            missing?.focus();
            return;
        }
        sending = true; submit.disabled = true; submit.textContent = '確認中…';
        message.textContent = '投稿確認と回答の送信を行っています。';
        try {
            const token = participantToken();
            const turnstileToken = solver ? undefined : await challengeToken();
            const result = await api('solve', { token, answers, turnstileToken });
            if (!result.correct) { message.textContent = 'まだ正解ではありません。回答をもう一度確認してください。'; return; }
            applySolver(result.solver);
            message.textContent = '';
            openResult();
        } catch (error) { message.textContent = error.name === 'TimeoutError' ? '通信がタイムアウトしました。再送しても順位は重複しません。' : error.message; }
        finally {
            sending = false; submit.disabled = false; submit.textContent = '回答を送信！';
            if (widgetId !== undefined) window.turnstile.reset(widgetId);
        }
    });

    nameButton.addEventListener('click', () => { nameForm.hidden = false; document.querySelector('#display-name').focus(); });
    nameForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (savingName) return;
        if (!document.querySelector('#name-consent').checked) { nameMessage.textContent = 'お名前の公開への同意が必要です。'; return; }
        savingName = true;
        const button = nameForm.querySelector('button');
        button.disabled = true;
        nameMessage.textContent = 'お名前を登録中…';
        try {
            const result = await api('name', { token: participantToken(), name: document.querySelector('#display-name').value, consent: true });
            applySolver(result.solver);
            success.close();
        } catch (error) { nameMessage.textContent = error.message; }
        finally { savingName = false; button.disabled = false; }
    });
    success.addEventListener('cancel', event => { if (savingName) event.preventDefault(); });
    closeButton.addEventListener('click', () => { if (!savingName) success.close(); });
    success.addEventListener('close', () => { document.body.style.overflow = ''; submit.focus(); });
    resultButton.addEventListener('click', openResult);
    document.querySelector('#refresh-ranking').addEventListener('click', refreshRanking);

    // Do not allocate a new participant just by opening the page.
    try {
        const token = localStorage.getItem(STORAGE_KEY);
        if (/^[a-f0-9]{64}$/.test(token ?? '')) {
            api('me', { token }).then(result => { if (!solver) applySolver(result.solver); }).catch(() => {});
        }
    } catch { /* The submit handler explains storage errors when participation is attempted. */ }
}
