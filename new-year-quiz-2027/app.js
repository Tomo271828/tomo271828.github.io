import { normalizeAnswer } from './quiz.js?v=interface-2';
import { setupRanking } from './ranking.js?v=answer-marks-12';
import { setupCarousel } from './carousel.js?v=touch-pinch-4';
import { setupPhotoViewer } from './photo-viewer.js?v=page-controls-8';

const openPhoto = setupPhotoViewer();
setupCarousel(openPhoto);

const questionButtons = [...document.querySelectorAll('.question-photo')];
const questionPhotos = questionButtons.map(button => {
    const image = button.querySelector('img');
    return { src: image.src, fullSrc: image.src, alt: image.alt, width: Number(image.getAttribute('width')), height: Number(image.getAttribute('height')) };
});
questionButtons.forEach((button, index) => {
    button.addEventListener('click', () => openPhoto(button.querySelector('img'), button, questionPhotos, index));
});

const message = document.querySelector('#answer-message');
document.addEventListener('input', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.matches('.letter-answer, .final-answer')) return;
    input.value = normalizeAnswer(input.value).replace(/[^0-9]/g, '');
    const peers = input.dataset.answerId ? document.querySelectorAll(`[data-answer-id="${input.dataset.answerId}"]`) : [input];
    for (const peer of peers) {
        peer.value = input.value;
        peer.classList.toggle('has-value', peer.value.length > 0);
        peer.removeAttribute('aria-invalid');
    }
    message.textContent = '';
});
setupRanking();

const equationInput = document.querySelector('.equation input');
new ResizeObserver(() => {
    document.querySelector('.quiz').style.setProperty('--answer-field-width', `${equationInput.getBoundingClientRect().width}px`);
}).observe(equationInput);

const backToTop = document.querySelector('.back-to-top');
const updateBackToTop = () => backToTop.classList.toggle('is-visible', window.scrollY > 180);
window.addEventListener('scroll', updateBackToTop, { passive: true });
window.addEventListener('pageshow', updateBackToTop);
updateBackToTop();
backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});
