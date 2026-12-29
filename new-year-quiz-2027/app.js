import { checkAnswers, normalizeAnswer } from './quiz.js';

const photoCount = 11;
const photoNames = ['全体.JPG', 'IMG_9840.JPG', 'IMG_9841.JPG', 'IMG_9842.JPG', 'IMG_9843.JPG', 'IMG_9845.JPG', 'IMG_9846.JPG', 'IMG_9847.JPG', 'IMG_9848.JPG', 'IMG_9851.JPG', 'IMG_9862.JPG'];
const viewport = document.querySelector('.carousel-window');
const track = document.querySelector('.carousel-track');
const dots = document.querySelector('.carousel-dots');
let currentPhoto = 0;

// A copy at either end provides the neighboring photographs at the edges.
for (const index of [photoCount - 1, ...Array.from({ length: photoCount }, (_, i) => i), 0]) {
    const slide = document.createElement('figure');
    slide.className = 'carousel-slide';
    const img = document.createElement('img');
    img.src = `./images/photo-${String(index).padStart(2, '0')}.jpg`;
    img.alt = index === 0 ? '年賀状2027・全体の写真' : `年賀状2027・写真 ${index}（${photoNames[index]}）`;
    img.width = 1800;
    img.height = 1010;
    img.draggable = false;
    img.loading = index <= 1 ? 'eager' : 'lazy';
    slide.append(img);
    track.append(slide);
}
for (let index = 0; index < photoCount; index++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `${index + 1}枚目：${photoNames[index]}`);
    button.addEventListener('click', () => showPhoto(index));
    dots.append(button);
}

function showPhoto(index) {
    currentPhoto = (index + photoCount) % photoCount;
    const width = track.querySelector('.carousel-slide').getBoundingClientRect().width;
    const gap = Number.parseFloat(getComputedStyle(track).columnGap);
    track.style.transform = `translateX(-${(currentPhoto + 1) * (width + gap)}px)`;
    [...dots.children].forEach((dot, i) => dot.setAttribute('aria-current', String(i === currentPhoto)));
    [...track.children].forEach((slide, i) => slide.setAttribute('aria-hidden', String(i !== currentPhoto + 1)));
    document.querySelector('#photo-status').textContent = `${currentPhoto + 1} / ${photoCount}：${photoNames[currentPhoto]}`;
}
document.querySelector('.previous').addEventListener('click', () => showPhoto(currentPhoto - 1));
document.querySelector('.next').addEventListener('click', () => showPhoto(currentPhoto + 1));
viewport.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        showPhoto(currentPhoto + (event.key === 'ArrowRight' ? 1 : -1));
    }
});
let touchStart = null;
viewport.addEventListener('touchstart', event => {
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
viewport.addEventListener('touchend', event => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) showPhoto(currentPhoto + (dx < 0 ? 1 : -1));
    touchStart = null;
}, { passive: true });
viewport.addEventListener('touchcancel', () => { touchStart = null; });
new ResizeObserver(() => showPhoto(currentPhoto)).observe(viewport);
showPhoto(0);

const form = document.querySelector('#answer-form');
const message = document.querySelector('#answer-message');
const success = document.querySelector('#success-dialog');
form.addEventListener('input', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    input.value = normalizeAnswer(input.value).replace(/[^0-9]/g, '');
    input.classList.toggle('has-value', input.value.length > 0);
    input.removeAttribute('aria-invalid');
    message.textContent = '';
});
form.addEventListener('submit', event => {
    event.preventDefault();
    const answers = Object.fromEntries(new FormData(form));
    const result = checkAnswers(answers);
    for (const input of form.querySelectorAll('input')) input.removeAttribute('aria-invalid');
    if (result === 'incomplete') {
        message.textContent = 'A〜Eと全体の回答をすべて入力してください。';
        const missing = [...form.querySelectorAll('input')].find(input => !input.value);
        missing?.setAttribute('aria-invalid', 'true');
        missing?.focus();
    } else if (result === 'incorrect') {
        message.textContent = 'まだ正解ではありません。回答をもう一度確認してください。';
    } else {
        message.textContent = '';
        success.showModal();
        document.body.style.overflow = 'hidden';
        document.querySelector('#success-title').focus();
    }
});
document.querySelector('#close-success').addEventListener('click', () => success.close());
success.addEventListener('close', () => {
    document.body.style.overflow = '';
    document.querySelector('.submit-answer').focus();
});
