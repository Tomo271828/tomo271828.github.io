export function setupCarousel(openPhoto) {
    const names = ['全体.JPG', 'IMG_9840.JPG', 'IMG_9841.JPG', 'IMG_9842.JPG', 'IMG_9843.JPG', 'IMG_9845.JPG', 'IMG_9846.JPG', 'IMG_9847.JPG', 'IMG_9848.JPG', 'IMG_9851.JPG', 'IMG_9862.JPG'];
    const count = names.length;
    const photos = names.map((name, index) => ({
        src: `./images/photo-${String(index).padStart(2, '0')}.jpg`,
        fullSrc: `./images/full/photo-${String(index).padStart(2, '0')}.webp`,
        alt: index === 0 ? '年賀状2027・全体の写真' : `年賀状2027・写真 ${index}（${name}）`,
        width: 1800, height: 1010,
    }));
    const viewport = document.querySelector('.carousel-window');
    const track = document.querySelector('.carousel-track');
    const dots = document.querySelector('.carousel-dots');
    let current = 0, position = 0, moving = false, timer, pressStart = null, suppressClickUntil = 0;

    // Two copies on each side keep both neighboring slides visible while crossing an end.
    for (const index of [count - 2, count - 1, ...names.map((_, i) => i), 0, 1]) {
        const slide = document.createElement('figure');
        slide.className = 'carousel-slide';
        const img = document.createElement('img');
        img.src = `./images/photo-${String(index).padStart(2, '0')}.jpg`;
        img.alt = index === 0 ? '年賀状2027・全体の写真' : `年賀状2027・写真 ${index}（${names[index]}）`;
        img.width = 1800;
        img.height = 1010;
        img.draggable = false;
        img.dataset.fullSrc = `./images/full/photo-${String(index).padStart(2, '0')}.webp`;
        img.loading = index <= 1 || index === count - 1 ? 'eager' : 'lazy';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'carousel-photo';
        button.setAttribute('aria-label', `${names[index]}を拡大`);
        button.setAttribute('aria-haspopup', 'dialog');
        button.append(img);
        button.addEventListener('click', event => {
            if (!moving && (event.detail === 0 || performance.now() >= suppressClickUntil)) openPhoto(img, button, photos, index);
        });
        slide.append(button);
        track.append(slide);
    }
    names.forEach((name, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', `${index + 1}枚目：${name}`);
        button.addEventListener('click', () => showPhoto(index));
        dots.append(button);
    });

    function render() {
        const width = track.querySelector('.carousel-slide').getBoundingClientRect().width;
        const gap = Number.parseFloat(getComputedStyle(track).columnGap);
        track.style.transform = `translateX(-${(position + 2) * (width + gap)}px)`;
        [...dots.children].forEach((dot, index) => dot.setAttribute('aria-current', String(index === current)));
        [...track.children].forEach((slide, index) => {
            slide.setAttribute('aria-hidden', String(index !== position + 2));
            slide.querySelector('button').tabIndex = index === position + 2 ? 0 : -1;
        });
        document.querySelector('#photo-status').textContent = `${current + 1} / ${count}：${names[current]}`;
    }

    function snap() {
        clearTimeout(timer);
        moving = false;
        position = current;
        track.style.transition = 'none';
        render();
        // Commit the identical original slide before restoring the transition.
        void track.offsetWidth;
        track.style.transition = '';
    }

    function finish() {
        if (!moving) return;
        if (position < 0 || position >= count) snap();
        else { clearTimeout(timer); moving = false; }
    }

    function showPhoto(index) {
        if (moving || index === current) return;
        current = (index + count) % count;
        position = index;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { snap(); return; }
        moving = true;
        render();
        // Transition events can be skipped when a tab is hidden or resized.
        timer = setTimeout(finish, 500);
    }
    track.addEventListener('transitionend', event => { if (event.target === track && event.propertyName === 'transform') finish(); });
    document.querySelector('.previous').addEventListener('click', () => showPhoto(current - 1));
    document.querySelector('.next').addEventListener('click', () => showPhoto(current + 1));
    viewport.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            showPhoto(current + (event.key === 'ArrowRight' ? 1 : -1));
        }
    });
    let touchStart = null;
    viewport.addEventListener('pointerdown', event => { pressStart = { x: event.clientX, y: event.clientY }; suppressClickUntil = 0; });
    viewport.addEventListener('pointermove', event => {
        if (pressStart && Math.hypot(event.clientX - pressStart.x, event.clientY - pressStart.y) > 8) suppressClickUntil = performance.now() + 500;
    });
    for (const type of ['pointerup', 'pointercancel']) viewport.addEventListener(type, () => { pressStart = null; });
    viewport.addEventListener('touchstart', event => {
        touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    viewport.addEventListener('touchend', event => {
        if (!touchStart) return;
        const dx = event.changedTouches[0].clientX - touchStart.x;
        const dy = event.changedTouches[0].clientY - touchStart.y;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { suppressClickUntil = performance.now() + 500; showPhoto(current + (dx < 0 ? 1 : -1)); }
        touchStart = null;
    }, { passive: true });
    viewport.addEventListener('touchcancel', () => { touchStart = null; });
    new ResizeObserver(snap).observe(viewport);
    snap();
}
