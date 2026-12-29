const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

export function boundedView(view, image, stage) {
    const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.scale));
    const maxX = Math.max(0, (image.width * scale - stage.width) / 2);
    const maxY = Math.max(0, (image.height * scale - stage.height) / 2);
    return { scale, x: maxX ? Math.max(-maxX, Math.min(maxX, view.x)) : 0, y: maxY ? Math.max(-maxY, Math.min(maxY, view.y)) : 0 };
}

export function zoomAt(view, scale, point) {
    scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
    const ratio = scale / view.scale;
    return { scale, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio };
}

export function pinchView(start, center, distance) {
    const next = zoomAt(start.view, start.view.scale * distance / start.distance, start.center);
    return { ...next, x: next.x + center.x - start.center.x, y: next.y + center.y - start.center.y };
}

export function setupPhotoViewer() {
    const dialog = document.querySelector('#photo-viewer');
    const stage = document.querySelector('#photo-stage');
    const image = document.querySelector('#viewer-image');
    const zoomIn = document.querySelector('#photo-zoom-in');
    const zoomOut = document.querySelector('#photo-zoom-out');
    const reset = document.querySelector('#photo-zoom-reset');
    const pointers = new Map();
    let view = { scale: 1, x: 0, y: 0 }, base = { width: 0, height: 0 };
    let gesture = null, opener, oldOverflow, generation = 0, lastTap = null, tapStart = null;
    let usedMultiplePointers = false, lastTouchTime = -Infinity, sourceSize = { width: 1800, height: 1010 };

    function localPoint(point) {
        const rect = stage.getBoundingClientRect();
        return { x: point.x - rect.left - rect.width / 2, y: point.y - rect.top - rect.height / 2 };
    }

    function render() {
        const size = { width: stage.clientWidth, height: stage.clientHeight };
        view = boundedView(view, base, size);
        image.style.transform = `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
        reset.textContent = `${Math.round(view.scale * 100)}%`;
        zoomIn.disabled = view.scale >= MAX_ZOOM;
        zoomOut.disabled = view.scale <= MIN_ZOOM;
        stage.classList.toggle('is-zoomed', view.scale > MIN_ZOOM);
    }

    function fitImage() {
        if (!dialog.open) return;
        const fit = Math.min(stage.clientWidth / sourceSize.width, stage.clientHeight / sourceSize.height, 1);
        base = { width: sourceSize.width * fit, height: sourceSize.height * fit };
        image.style.width = `${base.width}px`;
        image.style.height = `${base.height}px`;
        render();
        startGesture();
    }

    function resetView() {
        view = { scale: 1, x: 0, y: 0 };
        render();
        startGesture();
    }

    function zoom(scale, point = { x: 0, y: 0 }) {
        view = zoomAt(view, scale, point);
        render();
        startGesture();
    }

    function toggleZoom(point) { zoom(view.scale > 1 ? 1 : 2.5, point); }

    function centerAndDistance() {
        const [first, second] = [...pointers.values()];
        if (!first) return null;
        if (!second) return { center: localPoint(first), distance: 0 };
        return {
            center: localPoint({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }),
            distance: Math.hypot(second.x - first.x, second.y - first.y),
        };
    }

    function startGesture() {
        const points = centerAndDistance();
        gesture = points ? { ...points, view: { ...view } } : null;
    }

    stage.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.pointerType !== 'mouse') lastTouchTime = performance.now();
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        stage.setPointerCapture(event.pointerId);
        if (pointers.size === 1) {
            usedMultiplePointers = false;
            tapStart = { x: event.clientX, y: event.clientY, time: performance.now(), moved: false };
        } else { usedMultiplePointers = true; lastTap = null; }
        stage.classList.add('is-dragging');
        startGesture();
    });
    stage.addEventListener('pointermove', event => {
        if (!pointers.has(event.pointerId)) return;
        if (tapStart && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > 8) tapStart.moved = true;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const next = centerAndDistance();
        if (!gesture || !next) return;
        if (pointers.size >= 2 && gesture.distance > 0) view = pinchView(gesture, next.center, next.distance);
        else view = { ...gesture.view, x: gesture.view.x + next.center.x - gesture.center.x, y: gesture.view.y + next.center.y - gesture.center.y };
        render();
    });

    function releasePointer(event) {
        if (!pointers.has(event.pointerId)) return;
        if (event.pointerType !== 'mouse') lastTouchTime = performance.now();
        if (event.type === 'pointerup' && pointers.size === 1 && event.pointerType !== 'mouse' && !usedMultiplePointers && tapStart && !tapStart.moved && performance.now() - tapStart.time < 300) {
            const point = { x: event.clientX, y: event.clientY };
            if (lastTap && performance.now() - lastTap.time < 300 && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 24) {
                toggleZoom(localPoint(point));
                lastTap = null;
            } else lastTap = { ...point, time: performance.now() };
        }
        pointers.delete(event.pointerId);
        if (!pointers.size) { stage.classList.remove('is-dragging'); tapStart = null; }
        startGesture();
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, releasePointer);
    stage.addEventListener('dblclick', event => {
        event.preventDefault();
        if (performance.now() - lastTouchTime < 500) return;
        toggleZoom(localPoint({ x: event.clientX, y: event.clientY }));
    });
    stage.addEventListener('wheel', event => {
        event.preventDefault();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
        zoom(view.scale * Math.exp(-event.deltaY * unit * .002), localPoint({ x: event.clientX, y: event.clientY }));
    }, { passive: false });
    zoomIn.addEventListener('click', () => zoom(view.scale * 1.5));
    zoomOut.addEventListener('click', () => zoom(view.scale / 1.5));
    reset.addEventListener('click', resetView);
    document.querySelector('#photo-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (['+', '=', '-', '0', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            event.preventDefault();
            if (event.key === '+' || event.key === '=') zoom(view.scale * 1.5);
            else if (event.key === '-') zoom(view.scale / 1.5);
            else if (event.key === '0') resetView();
            else {
                view.x += event.key === 'ArrowLeft' ? 60 : event.key === 'ArrowRight' ? -60 : 0;
                view.y += event.key === 'ArrowUp' ? 60 : event.key === 'ArrowDown' ? -60 : 0;
                render();
            }
        }
    });
    new ResizeObserver(fitImage).observe(stage);
    dialog.addEventListener('close', () => {
        generation++;
        pointers.clear();
        gesture = tapStart = lastTap = null;
        stage.classList.remove('is-dragging');
        document.body.style.overflow = oldOverflow;
        image.removeAttribute('src');
        if (opener?.isConnected) opener.focus({ preventScroll: true });
    });

    return function openPhoto(source, button) {
        generation++;
        const requestGeneration = generation;
        opener = button.closest('[aria-hidden="true"]') ? document.querySelector('.carousel-window') : button;
        oldOverflow = document.body.style.overflow;
        sourceSize = { width: source.naturalWidth || source.width, height: source.naturalHeight || source.height };
        image.alt = source.alt;
        image.src = source.currentSrc || source.src;
        view = { scale: 1, x: 0, y: 0 };
        dialog.showModal();
        document.body.style.overflow = 'hidden';
        fitImage();
        stage.focus({ preventScroll: true });
        // Load the full-resolution asset only while viewing this photograph.
        const full = new Image();
        full.onload = () => {
            if (!dialog.open || generation !== requestGeneration) return;
            sourceSize = { width: full.naturalWidth, height: full.naturalHeight };
            image.src = full.src;
            fitImage();
        };
        full.src = source.dataset.fullSrc;
    };
}
