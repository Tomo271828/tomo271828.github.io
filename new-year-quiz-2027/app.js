import { normalizeAnswer } from './quiz.js?v=interface-2';
import { setupRanking } from './ranking.js?v=ranking-link-1';
import { setupCarousel } from './carousel.js?v=question-inputs-3';
import { setupPhotoViewer } from './photo-viewer.js?v=question-inputs-3';

setupCarousel(setupPhotoViewer());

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
