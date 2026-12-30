import { isComplete } from './quiz.js?v=interface-2';
import { rankingRows } from './ranking-view.js?v=interface-2';

const API = 'https://new-year-quiz-2027-api.shinchoku-kanri-bot.workers.dev';
const STORAGE_KEY = 'new-year-quiz-2027-participant';

function storedParticipantToken() {
    try {
        const token = localStorage.getItem(STORAGE_KEY);
        return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null;
    } catch { return null; }
}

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
    const successActions = document.querySelector('.success-actions');
    const rankingLink = document.querySelector('#show-ranking');
    const rankingDialog = document.querySelector('#ranking-dialog');
    const rankingOnlyList = document.querySelector('#ranking-only-list');
    const rankingOnlyStatus = document.querySelector('#ranking-only-status');
    let solver = null, sending = false, savingName = false, openingRanking = false, returnFocus = submit;
    const answerMarks = new Map();
    for (const input of form.querySelectorAll('.equation input')) {
        const mark = document.createElement('span');
        mark.className = 'answer-mark';
        mark.hidden = true;
        mark.setAttribute('role', 'img');
        input.parentElement.append(mark);
        answerMarks.set(input.name, mark);
    }
    function clearAnswerMarks() {
        for (const mark of answerMarks.values()) mark.hidden = true;
    }
    function showAnswerMarks(checks, submitted) {
        const current = Object.fromEntries(new FormData(form));
        if (!isComplete(current) || !['A', 'B', 'C', 'D', 'E', 'total'].every(key => current[key] === submitted[key])
            || !checks || ![...answerMarks.keys()].every(key => typeof checks[key] === 'boolean')) return;
        for (const [key, mark] of answerMarks) {
            mark.textContent = checks[key] ? '○' : '×';
            mark.classList.toggle('is-correct', checks[key]);
            mark.classList.toggle('is-incorrect', !checks[key]);
            mark.setAttribute('aria-label', `${key}：${checks[key] ? '正解' : '不正解'}`);
            mark.hidden = false;
        }
    }
    document.addEventListener('input', event => {
        if (event.target.matches?.('.letter-answer, .final-answer')) clearAnswerMarks();
    });

    function applySolver(value) {
        solver = value;
        rankingLink.hidden = !solver;
        if (!solver) return;
        document.querySelector('#your-rank').textContent = `あなたは ${solver.rank} 番目に正解しました`;
        nameButton.hidden = solver.named || solver.moderated;
        successActions.hidden = false;
        nameForm.hidden = true;
        nameMessage.textContent = '';
    }

    function drawRanking(entries, list = document.querySelector('#ranking-list')) {
        list.replaceChildren();
        for (const entry of rankingRows(entries, solver)) {
            const item = document.createElement('li');
            item.textContent = `${entry.rank}位　${entry.name}`;
            if (entry.rank === solver?.rank) item.setAttribute('aria-current', 'true');
            list.append(item);
        }
    }

    async function refreshRanking(list = document.querySelector('#ranking-list'), status = document.querySelector('#ranking-status')) {
        status.textContent = '';
        try {
            const result = await api('ranking');
            drawRanking(result.entries, list);
        } catch (error) { status.textContent = error.message; }
    }

    function openResult(opener = submit) {
        if (!solver) return;
        returnFocus = opener;
        applySolver(solver);
        drawRanking([]);
        success.showModal();
        document.body.style.overflow = 'hidden';
        document.querySelector('#success-title').focus();
        void refreshRanking();
    }

    function openRanking() {
        drawRanking([], rankingOnlyList);
        rankingDialog.showModal();
        document.body.style.overflow = 'hidden';
        document.querySelector('#ranking-title').focus();
        void refreshRanking(rankingOnlyList, rankingOnlyStatus);
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sending) return;
        clearAnswerMarks();
        const answers = Object.fromEntries(new FormData(form));
        if (!isComplete(answers)) {
            message.textContent = 'A〜Eと全体の回答をすべて数字で入力してください。';
            const missing = [...form.querySelectorAll('input')].find(input => !/^\d+$/.test(input.value));
            missing?.setAttribute('aria-invalid', 'true');
            missing?.focus();
            return;
        }
        sending = true; submit.disabled = true; submit.textContent = '確認中…';
        message.textContent = '';
        try {
            const token = participantToken();
            const turnstileToken = solver ? undefined : await challengeToken();
            const result = await api('solve', { token, answers, turnstileToken });
            showAnswerMarks(result.checks, answers);
            if (!result.correct) { message.textContent = 'まだ正解ではありません。回答をもう一度確認してください。'; return; }
            applySolver(result.solver);
            message.textContent = '';
            openResult();
        } catch (error) { message.textContent = error.name === 'TimeoutError' ? '通信がタイムアウトしました。もう一度お試しください。' : error.message; }
        finally {
            sending = false; submit.disabled = false; submit.textContent = '回答を送信！';
            if (widgetId !== undefined) window.turnstile.reset(widgetId);
        }
    });

    nameButton.addEventListener('click', () => {
        nameForm.hidden = false;
        successActions.hidden = true;
        document.querySelector('#display-name').focus();
    });
    nameForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (savingName) return;
        savingName = true;
        const button = nameForm.querySelector('button');
        button.disabled = true;
        nameMessage.textContent = '';
        try {
            const result = await api('name', { token: participantToken(), name: document.querySelector('#display-name').value, consent: true });
            applySolver(result.solver);
            drawRanking([]);
            document.querySelector('#success-title').focus();
            await refreshRanking();
        } catch (error) { nameMessage.textContent = error.message; }
        finally { savingName = false; button.disabled = false; }
    });
    success.addEventListener('cancel', event => { if (savingName) event.preventDefault(); });
    success.addEventListener('click', event => {
        if (savingName || event.target !== success) return;
        const rect = success.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) success.close();
    });
    closeButton.addEventListener('click', () => { if (!savingName) success.close(); });
    success.addEventListener('close', () => { document.body.style.overflow = ''; returnFocus.focus(); });
    document.querySelector('#close-ranking').addEventListener('click', () => rankingDialog.close());
    rankingDialog.addEventListener('click', event => {
        if (event.target !== rankingDialog) return;
        const rect = rankingDialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) rankingDialog.close();
    });
    rankingDialog.addEventListener('close', () => {
        document.body.style.overflow = '';
        rankingLink.focus({ preventScroll: true });
    });
    rankingLink.addEventListener('click', async event => {
        event.preventDefault();
        if (openingRanking || sending || savingName) return;
        const token = storedParticipantToken();
        if (!token) { applySolver(null); return; }
        openingRanking = true;
        rankingLink.setAttribute('aria-busy', 'true');
        message.textContent = '';
        try {
            const result = await api('me', { token });
            applySolver(result.solver);
            if (solver) openRanking();
        } catch (error) { message.textContent = error.message; }
        finally { openingRanking = false; rankingLink.removeAttribute('aria-busy'); }
    });

    const existingToken = storedParticipantToken();
    if (existingToken) {
        // A token alone is not proof of a correct submission; check the saved record.
        api('me', { token: existingToken }).then(result => { if (!solver) applySolver(result.solver); }).catch(() => {});
    }
}
