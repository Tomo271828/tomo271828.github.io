import { normalizeAnswer } from './quiz.js?v=interface-2';
import { setupRanking } from './ranking.js?v=ranking-link-1';
import { setupCarousel } from './carousel.js?v=photo-popup-2';
import { setupPhotoViewer } from './photo-viewer.js?v=photo-popup-2';

setupCarousel(setupPhotoViewer());

const form = document.querySelector('#answer-form');
const message = document.querySelector('#answer-message');
form.addEventListener('input', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    input.value = normalizeAnswer(input.value).replace(/[^0-9]/g, '');
    input.classList.toggle('has-value', input.value.length > 0);
    input.removeAttribute('aria-invalid');
    message.textContent = '';
});
setupRanking();
