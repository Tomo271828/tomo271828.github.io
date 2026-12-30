const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

export function maximumZoom(source, fitted, pixelRatio = 1) {
    if (!fitted.width || !fitted.height) return MIN_ZOOM;
    const ratio = Math.max(1, pixelRatio);
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, source.width / (fitted.width * ratio), source.height / (fitted.height * ratio)));
}

export function boundedView(view, image, stage, limit = MAX_ZOOM) {
    const scale = Math.min(MAX_ZOOM, limit, Math.max(MIN_ZOOM, view.scale));
    // While zoomed, let each image edge reach the viewing area's center.
    const maxX = scale > MIN_ZOOM ? image.width * scale / 2 : 0;
    const maxY = scale > MIN_ZOOM ? image.height * scale / 2 : 0;
    return { scale, x: maxX ? Math.max(-maxX, Math.min(maxX, view.x)) : 0, y: maxY ? Math.max(-maxY, Math.min(maxY, view.y)) : 0 };
}

export function zoomAt(view, scale, point, limit = MAX_ZOOM) {
    scale = Math.min(MAX_ZOOM, limit, Math.max(MIN_ZOOM, scale));
    const ratio = scale / view.scale;
    return { scale, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio };
}

export function pinchView(start, center, distance, limit = MAX_ZOOM) {
    const next = zoomAt(start.view, start.view.scale * distance / Math.max(1, start.distance), start.center, limit);
    return { ...next, x: next.x + center.x - start.center.x, y: next.y + center.y - start.center.y };
}

export function setupPhotoViewer() {
    const dialog = document.querySelector('#photo-viewer');
    const stage = document.querySelector('#photo-stage');
    const image = document.querySelector('#viewer-image');
    const zoomIn = document.querySelector('#photo-zoom-in');
    const zoomOut = document.querySelector('#photo-zoom-out');
    const reset = document.querySelector('#photo-zoom-reset');
    const previousPhoto = document.querySelector('#photo-previous');
    const nextPhoto = document.querySelector('#photo-next');
    const useTouchEvents = 'ontouchstart' in globalThis;
    const pointers = new Map();
    let view = { scale: 1, x: 0, y: 0 }, base = { width: 0, height: 0 };
    let gesture = null, opener, oldOverflow, generation = 0, lastTap = null, tapStart = null;
    let usedMultiplePointers = false, lastTouchTime = -Infinity, sourceSize = { width: 1800, height: 1010 };
    let photos = [], currentPhoto = 0, zoomLimit = 1;

    function localPoint(point) {
        const rect = stage.getBoundingClientRect();
        return { x: point.x - rect.left - rect.width / 2, y: point.y - rect.top - rect.height / 2 };
    }

    function render() {
        const size = { width: stage.clientWidth, height: stage.clientHeight };
        view = boundedView(view, base, size, zoomLimit);
        const ratio = Math.max(1, globalThis.devicePixelRatio || 1);
        const round = value => Math.round(value * ratio) / ratio;
        const width = round(base.width * view.scale), height = round(base.height * view.scale);
        // Resize the image itself so the browser samples the full-resolution source at each zoom.
        image.style.width = `${width}px`;
        image.style.height = `${height}px`;
        image.style.transform = `translate(${round((size.width - width) / 2 + view.x)}px, ${round((size.height - height) / 2 + view.y)}px)`;
        reset.textContent = `${Math.round(view.scale * 100)}%`;
        zoomIn.disabled = view.scale >= zoomLimit - .000001;
        zoomOut.disabled = view.scale <= MIN_ZOOM;
        stage.classList.toggle('is-zoomed', view.scale > MIN_ZOOM);
    }

    function fitImage() {
        if (!dialog.open) return;
        const fit = Math.min(stage.clientWidth / sourceSize.width, stage.clientHeight / sourceSize.height, 1);
        base = { width: sourceSize.width * fit, height: sourceSize.height * fit };
        zoomLimit = maximumZoom(sourceSize, base, globalThis.devicePixelRatio || 1);
        render();
        startGesture();
    }

    function resetView() {
        view = { scale: 1, x: 0, y: 0 };
        render();
        startGesture();
    }

    function zoom(scale, point = { x: 0, y: 0 }) {
        view = zoomAt(view, scale, point, zoomLimit);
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

    function beginPointer(event, capture = true) {
        if (event.target?.closest?.('button')) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.pointerType !== 'mouse') lastTouchTime = performance.now();
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (capture) stage.setPointerCapture(event.pointerId);
        if (pointers.size === 1) {
            usedMultiplePointers = false;
            tapStart = { x: event.clientX, y: event.clientY, time: performance.now(), moved: false, scale: view.scale };
        } else { usedMultiplePointers = true; lastTap = null; }
        stage.classList.add('is-dragging');
        startGesture();
    }
    function movePointer(event, renderNow = true) {
        if (!pointers.has(event.pointerId)) return;
        if (tapStart && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > 8) tapStart.moved = true;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (renderNow) moveGesture();
    }
    function moveGesture() {
        const next = centerAndDistance();
        if (!gesture || !next) return;
        if (pointers.size >= 2) view = pinchView(gesture, next.center, next.distance, zoomLimit);
        else view = { ...gesture.view, x: gesture.view.x + next.center.x - gesture.center.x, y: gesture.view.y + next.center.y - gesture.center.y };
        render();
    }

    function releasePointer(event) {
        if (!pointers.has(event.pointerId)) return;
        if (event.pointerType !== 'mouse') lastTouchTime = performance.now();
        if (event.type === 'pointerup' && pointers.size === 1 && !usedMultiplePointers && tapStart && tapStart.scale === 1 && view.scale === 1 && photos.length > 1) {
            const dx = event.clientX - tapStart.x, dy = event.clientY - tapStart.y;
            if (performance.now() - tapStart.time < 1000 && Math.abs(dx) >= Math.max(48, stage.clientWidth * .15) && Math.abs(dx) > Math.abs(dy) * 1.5) {
                showPhoto(currentPhoto + (dx < 0 ? 1 : -1));
                return;
            }
        }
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
    // Handle touch coordinates directly, without depending on pointer capture or mixing event families.
    stage.addEventListener('pointerdown', event => {
        if (useTouchEvents && event.pointerType === 'touch') return;
        beginPointer(event);
    });
    stage.addEventListener('pointermove', event => {
        if (useTouchEvents && event.pointerType === 'touch') return;
        movePointer(event);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, event => {
        if (useTouchEvents && event.pointerType === 'touch') return;
        releasePointer(event);
    });
    if (useTouchEvents) {
        const asPointer = (touch, type, target) => ({ type, target, pointerType: 'touch', pointerId: touch.identifier, clientX: touch.clientX, clientY: touch.clientY });
        stage.addEventListener('touchstart', event => {
            if (event.target?.closest?.('button')) return;
            if (event.cancelable) event.preventDefault();
            for (const touch of event.changedTouches) beginPointer(asPointer(touch, 'pointerdown', event.target), false);
        }, { passive: false });
        stage.addEventListener('touchmove', event => {
            if (!pointers.size) return;
            if (event.cancelable) event.preventDefault();
            // Update both fingers before calculating their distance and midpoint.
            for (const touch of event.changedTouches) movePointer(asPointer(touch, 'pointermove', event.target), false);
            moveGesture();
        }, { passive: false });
        for (const type of ['touchend', 'touchcancel']) stage.addEventListener(type, event => {
            if (!pointers.size) return;
            if (event.cancelable) event.preventDefault();
            for (const touch of event.changedTouches) releasePointer(asPointer(touch, type === 'touchend' ? 'pointerup' : 'pointercancel', event.target));
        }, { passive: false });
    }
    stage.addEventListener('dblclick', event => {
        if (event.target?.closest?.('button')) return;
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
    previousPhoto.addEventListener('click', () => showPhoto(currentPhoto - 1));
    nextPhoto.addEventListener('click', () => showPhoto(currentPhoto + 1));
    document.querySelector('#photo-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (['+', '=', '-', '0', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            event.preventDefault();
            if (event.key === '+' || event.key === '=') zoom(view.scale * 1.5);
            else if (event.key === '-') zoom(view.scale / 1.5);
            else if (event.key === '0') resetView();
            else if (view.scale === 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) showPhoto(currentPhoto + (event.key === 'ArrowRight' ? 1 : -1));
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
        stage.removeAttribute('aria-busy');
        if (opener?.isConnected) opener.focus({ preventScroll: true });
    });

    function showPhoto(index) {
        generation++;
        const requestGeneration = generation;
        currentPhoto = (index + photos.length) % photos.length;
        const photo = photos[currentPhoto];
        pointers.clear();
        gesture = tapStart = lastTap = null;
        stage.classList.remove('is-dragging');
        sourceSize = { width: photo.width, height: photo.height };
        image.alt = photo.alt;
        image.src = photo.src;
        view = { scale: 1, x: 0, y: 0 };
        stage.setAttribute('aria-busy', 'true');
        previousPhoto.disabled = nextPhoto.disabled = photos.length < 2;
        fitImage();
        // Load the full-resolution asset only while viewing this photograph.
        const full = new Image();
        full.onload = async () => {
            try { if (full.decode) await full.decode(); } catch { /* Use the loaded resource if explicit decoding is unavailable. */ }
            if (!dialog.open || generation !== requestGeneration) return;
            sourceSize = { width: full.naturalWidth, height: full.naturalHeight };
            image.src = full.src;
            stage.removeAttribute('aria-busy');
            fitImage();
        };
        full.onerror = () => {
            if (!dialog.open || generation !== requestGeneration) return;
            stage.removeAttribute('aria-busy');
            fitImage();
        };
        full.src = photo.fullSrc;
    }

    return function openPhoto(source, button, gallery, index = 0) {
        opener = button.closest('[aria-hidden="true"]') ? document.querySelector('.carousel-window') : button;
        oldOverflow = document.body.style.overflow;
        photos = gallery || [{ src: source.currentSrc || source.src, fullSrc: source.dataset.fullSrc, alt: source.alt, width: source.naturalWidth || source.width, height: source.naturalHeight || source.height }];
        dialog.showModal();
        document.body.style.overflow = 'hidden';
        showPhoto(index);
        stage.focus({ preventScroll: true });
    };
}
