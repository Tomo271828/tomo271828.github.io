import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundedView, zoomAt, pinchView, setupPhotoViewer } from '../new-year-quiz-2027/photo-viewer.js';

test('zoom keeps the point under the pointer fixed', () => {
    const original = { scale: 1.5, x: -40, y: 20 }, point = { x: 100, y: -50 };
    const result = zoomAt(original, 3, point);
    assert.equal((point.x - original.x) / original.scale, (point.x - result.x) / result.scale);
    assert.equal((point.y - original.y) / original.scale, (point.y - result.y) / result.scale);
});

test('image edges can reach the stage center even at 100 percent', () => {
    const image = { width: 400, height: 225 }, stage = { width: 400, height: 700 };
    const positive = boundedView({ scale: 2, x: 999, y: 999 }, image, stage);
    const negative = boundedView({ scale: 2, x: -999, y: -999 }, image, stage);
    assert.deepEqual(positive, { scale: 2, x: 400, y: 225 });
    assert.deepEqual(negative, { scale: 2, x: -400, y: -225 });
    assert.equal((stage.width - image.width * 2) / 2 + positive.x, stage.width / 2);
    assert.equal((stage.height - image.height * 2) / 2 + negative.y + image.height * 2, stage.height / 2);
    assert.deepEqual(boundedView({ scale: 1, x: 90, y: 30 }, { width: 400, height: 225 }, { width: 400, height: 700 }), { scale: 1, x: 90, y: 30 });
});

test('pinch doubles the scale and follows movement of the two-finger midpoint', () => {
    const start = { view: { scale: 1, x: 0, y: 0 }, center: { x: 50, y: 20 }, distance: 100 };
    assert.deepEqual(pinchView(start, { x: 80, y: 40 }, 200), { scale: 2, x: -20, y: 0 });
    assert.deepEqual(pinchView(start, { x: 70, y: 30 }, 100), { scale: 1, x: 20, y: 10 });
});

test('zoom is restricted to 100–500 percent and excessive pinch stays finite', () => {
    assert.equal(zoomAt({ scale: 1, x: 0, y: 0 }, .1, { x: 0, y: 0 }).scale, 1);
    assert.equal(zoomAt({ scale: 2, x: 0, y: 0 }, 100, { x: 0, y: 0 }).scale, 5);
    assert.deepEqual(pinchView({ view: { scale: 2, x: 0, y: 0 }, center: { x: 0, y: 0 }, distance: 1 }, { x: 10, y: 20 }, 10000), { scale: 5, x: 10, y: 20 });
});

function viewerHarness(t, pixelRatio = 1, touchEvents = false) {
    class Element {
        constructor() {
            this.listeners = new Map(); this.style = {}; this.open = false; this.clientWidth = 400; this.clientHeight = 700; this.isConnected = true;
            const classes = new Set();
            this.classList = { add: name => classes.add(name), remove: name => classes.delete(name), toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name) };
        }
        addEventListener(type, listener) { this.listeners.set(type, [...(this.listeners.get(type) || []), listener]); }
        emit(type, event = {}) { for (const listener of this.listeners.get(type) || []) listener({ type, preventDefault() {}, ...event }); }
        getBoundingClientRect() { return { left: 0, top: 0, right: 400, bottom: 700, width: 400, height: 700 }; }
        setPointerCapture() {}
        focus() { this.focused = true; }
        closest() { return null; }
        showModal() { this.open = true; }
        close() { this.open = false; this.emit('close'); }
        setAttribute(name, value) { this[name] = value; }
        removeAttribute(name) { delete this[name]; }
    }
    const ids = ['#photo-viewer', '#photo-stage', '#viewer-image', '#photo-zoom-in', '#photo-zoom-out', '#photo-zoom-reset', '#photo-close', '#photo-previous', '#photo-next'];
    const elements = new Map(ids.map(id => [id, new Element()])), pending = [];
    const previous = Object.fromEntries(['document', 'Image', 'ResizeObserver', 'devicePixelRatio', 'ontouchstart'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    t.after(() => { for (const [key, descriptor] of Object.entries(previous)) { if (!descriptor) delete globalThis[key]; else Object.defineProperty(globalThis, key, descriptor); } });
    globalThis.document = { querySelector: id => elements.get(id), body: { style: { overflow: '' } } };
    globalThis.Image = class { constructor() { this.naturalWidth = 6000; this.naturalHeight = 3368; pending.push(this); } async decode() {} };
    globalThis.ResizeObserver = class { observe() {} };
    Object.defineProperty(globalThis, 'devicePixelRatio', { value: pixelRatio, configurable: true });
    if (touchEvents) globalThis.ontouchstart = null;
    else delete globalThis.ontouchstart;
    const opener = new Element();
    const source = { naturalWidth: 1800, naturalHeight: 1010, alt: 'test', src: './thumb.jpg', dataset: { fullSrc: './full.webp' } };
    return { elements, pending, opener, source, open: setupPhotoViewer(), get: id => elements.get(`#${id}`) };
}

test('touch handlers pinch, pan, double-tap once and restore focus on close', async t => {
    const { get, pending, open, source, opener } = viewerHarness(t);
    open(source, opener);
    await pending[0].onload();
    const stage = get('photo-stage'), image = get('viewer-image'), reset = get('photo-zoom-reset');
    const touch = (type, id, x, y = 350) => stage.emit(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y });
    touch('pointerdown', 1, 100); touch('pointerdown', 2, 300); touch('pointermove', 2, 400);
    assert.equal(reset.textContent, '150%');
    touch('pointermove', 1, 0);
    assert.equal(reset.textContent, '200%');
    touch('pointerup', 2, 400); touch('pointermove', 1, 50);
    assert.equal(image.style.width, '800px');
    assert.match(image.style.transform, /^translate\(-150px,/);
    assert.doesNotMatch(image.style.transform, /scale/);
    touch('pointerup', 1, 50); reset.emit('click');
    for (let i = 0; i < 2; i++) { touch('pointerdown', 3, 200); touch('pointerup', 3, 200); }
    assert.equal(reset.textContent, '250%');
    stage.emit('dblclick', { clientX: 200, clientY: 350 });
    assert.equal(reset.textContent, '250%', 'compatibility dblclick must not undo a touch double-tap');
    get('photo-close').emit('click');
    assert.equal(get('photo-viewer').open, false);
    assert.equal(document.body.style.overflow, '');
    assert.equal(opener.focused, true);
});

test('popup arrows wrap, reset zoom and ignore stale full-resolution loads', async t => {
    const { get, pending, open, source, opener } = viewerHarness(t);
    const gallery = [0, 1, 2].map(i => ({ src: `thumb${i}.jpg`, fullSrc: `full${i}.webp`, alt: `photo${i}`, width: 1800, height: 1010 }));
    open(source, opener, gallery, 0);
    get('photo-previous').emit('click');
    assert.equal(get('viewer-image').alt, 'photo2');
    await pending[1].onload();
    await pending[0].onload();
    assert.equal(get('viewer-image').src, 'full2.webp');
    get('photo-zoom-in').emit('click');
    assert.equal(get('photo-zoom-reset').textContent, '150%');
    get('photo-next').emit('click');
    assert.equal(get('viewer-image').alt, 'photo0');
    assert.equal(get('photo-zoom-reset').textContent, '100%');
    get('photo-viewer').emit('keydown', { key: 'ArrowRight' });
    assert.equal(get('viewer-image').alt, 'photo1');
    get('photo-close').emit('click');
    await pending[3].onload();
    assert.equal(get('viewer-image').src, undefined);
});

test('high-density display allows 500 percent during and after full image loading', async t => {
    const { get, pending, open, source, opener } = viewerHarness(t, 3);
    open(source, opener);
    get('photo-zoom-in').emit('click');
    assert.equal(get('photo-zoom-reset').textContent, '150%');
    assert.equal(get('photo-zoom-in').disabled, false);
    await pending[0].onload();
    for (let i = 0; i < 12; i++) get('photo-zoom-in').emit('click');
    assert.equal(get('viewer-image').src, './full.webp');
    assert.equal(get('photo-zoom-reset').textContent, '500%');
    assert.equal(Number.parseFloat(get('viewer-image').style.width) * 3, 6000);
    assert.equal(get('photo-zoom-in').disabled, true);
    assert.doesNotMatch(get('viewer-image').style.transform, /scale/);
});

test('popup swipes navigate at fit size; vertical, cancelled, pinched and zoomed drags do not', async t => {
    const { get, pending, open, source, opener } = viewerHarness(t);
    const gallery = [0, 1, 2].map(i => ({ src: `thumb${i}.jpg`, fullSrc: `full${i}.webp`, alt: `photo${i}`, width: 1800, height: 1010 }));
    open(source, opener, gallery);
    const stage = get('photo-stage');
    const touch = (type, id, x, y = 350) => stage.emit(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y });
    const swipe = (x, endX, endY = 350, endType = 'pointerup') => {
        touch('pointerdown', 1, x); touch('pointermove', 1, endX, endY); touch(endType, 1, endX, endY);
    };
    swipe(300, 100);
    assert.equal(get('viewer-image').alt, 'photo1');
    swipe(100, 300);
    assert.equal(get('viewer-image').alt, 'photo0');
    swipe(100, 300);
    assert.equal(get('viewer-image').alt, 'photo2', 'right swipe wraps to last image');
    swipe(300, 100, 600);
    swipe(300, 100, 350, 'pointercancel');
    swipe(300, 280);
    assert.equal(get('viewer-image').alt, 'photo2');
    await pending.at(-1).onload();
    get('photo-zoom-in').emit('click');
    swipe(300, 100);
    assert.equal(get('viewer-image').alt, 'photo2', 'zoomed drag pans the current photo');
    get('photo-zoom-reset').emit('click');
    touch('pointerdown', 1, 100); touch('pointerdown', 2, 300);
    touch('pointerup', 2, 300); touch('pointerup', 1, 300);
    assert.equal(get('viewer-image').alt, 'photo2', 'two-finger gesture must never navigate');
});

test('native touch events pinch immediately, keep zoom after full image loads, and pan with one finger', async t => {
    const { get, pending, open, source, opener } = viewerHarness(t, 3, true);
    open(source, opener);
    const stage = get('photo-stage'), image = get('viewer-image'), reset = get('photo-zoom-reset');
    const point = (identifier, clientX, clientY = 350) => ({ identifier, clientX, clientY });
    let prevented = 0;
    const touch = (type, changedTouches) => stage.emit(type, { changedTouches, cancelable: true, preventDefault() { prevented++; } });
    stage.setPointerCapture = () => { throw new Error('touch must not depend on pointer capture'); };
    // Real mobile browsers also emit compatibility pointer events before TouchEvents.
    stage.emit('pointerdown', { pointerType: 'touch', pointerId: 99, clientX: 20, clientY: 350 });
    touch('touchstart', [point(1, 150)]);
    touch('touchstart', [point(2, 250)]);
    touch('touchmove', [point(1, 125), point(2, 275)]);
    assert.equal(reset.textContent, '150%', 'pinch works while the full-resolution download is pending');
    await pending[0].onload();
    assert.equal(reset.textContent, '150%', 'loading the full source preserves the current zoom');
    touch('touchmove', [point(1, 100), point(2, 300)]);
    assert.equal(reset.textContent, '200%');
    touch('touchend', [point(2, 300)]);
    touch('touchmove', [point(1, 150)]);
    assert.match(image.style.transform, /^translate\(-150px,/);
    touch('touchend', [point(1, 150)]);
    touch('touchstart', [point(3, 100), point(4, 300)]);
    touch('touchmove', [point(3, 150), point(4, 250)]);
    assert.equal(reset.textContent, '100%', 'pinch inward restores the fitting size');
    touch('touchcancel', [point(3, 150), point(4, 250)]);
    assert.ok(prevented > 0, 'native page gestures are prevented inside the image stage');
    assert.equal(image.src, './full.webp');
});

test('native touch swipes still navigate, buttons remain clickable, and cancellation recovers', t => {
    const { get, open, source, opener } = viewerHarness(t, 1, true);
    const gallery = [0, 1].map(i => ({ src: `thumb${i}.jpg`, fullSrc: `full${i}.webp`, alt: `photo${i}`, width: 1800, height: 1010 }));
    open(source, opener, gallery);
    const stage = get('photo-stage');
    const point = (identifier, clientX) => ({ identifier, clientX, clientY: 350 });
    let prevented = false;
    stage.emit('touchstart', { target: { closest: () => ({}) }, changedTouches: [point(3, 300)], cancelable: true, preventDefault() { prevented = true; } });
    assert.equal(prevented, false, 'navigation buttons must receive their normal click');
    stage.emit('touchstart', { changedTouches: [point(1, 300)] });
    stage.emit('touchcancel', { changedTouches: [point(1, 300)] });
    stage.emit('touchstart', { changedTouches: [point(2, 300)] });
    stage.emit('touchmove', { changedTouches: [point(2, 100)] });
    stage.emit('touchend', { changedTouches: [point(2, 100)] });
    assert.equal(get('viewer-image').alt, 'photo1');
});

test('100 percent panning and zoom reset preserve the viewed position instead of centering', async t => {
    const { get, pending, open, source, opener } = viewerHarness(t);
    const gallery = [0, 1].map(i => ({ src: `thumb${i}.jpg`, fullSrc: `full${i}.webp`, alt: `photo${i}`, width: 1800, height: 1010 }));
    open(source, opener, gallery);
    await pending[0].onload();
    let now = 0;
    t.mock.method(performance, 'now', () => now);
    const stage = get('photo-stage'), image = get('viewer-image');
    const touch = (type, x, y) => stage.emit(type, { pointerType: 'touch', pointerId: 1, clientX: x, clientY: y });
    touch('pointerdown', 100, 350);
    now = 350;
    touch('pointermove', 200, 390); touch('pointerup', 200, 390);
    assert.equal(image.alt, 'photo0', 'slow horizontal drag pans rather than changing the photo');
    assert.match(image.style.transform, /^translate\(100px,/);
    const fitTransform = image.style.transform;
    get('photo-zoom-in').emit('click');
    get('photo-zoom-reset').emit('click');
    assert.equal(get('photo-zoom-reset').textContent, '100%');
    assert.equal(image.style.transform, fitTransform, 'reset preserves the viewed location');
    get('photo-zoom-in').emit('click');
    get('photo-zoom-out').emit('click');
    assert.equal(image.style.transform, fitTransform, 'zooming down to 100 percent also preserves location');
});

test('maximum zoom remains 500 percent for every device pixel density', async t => {
    for (const dpr of [1, 2, 3, 4]) await t.test(`DPR ${dpr}`, async child => {
        const { get, pending, open, source, opener } = viewerHarness(child, dpr);
        open(source, opener);
        for (let i = 0; i < 10; i++) get('photo-zoom-in').emit('click');
        assert.equal(get('photo-zoom-reset').textContent, '500%');
        await pending[0].onload();
        get('photo-zoom-in').emit('click');
        assert.equal(get('photo-zoom-reset').textContent, '500%');
        assert.equal(get('photo-zoom-in').disabled, true);
    });
});

test('single-question viewer hides navigation and never changes images via keys or swipes', async t => {
    const { get, pending, open, source, opener } = viewerHarness(t);
    const photo = { src: 'question.jpg', fullSrc: 'question.jpg', alt: '問題B', width: 1280, height: 720 };
    open(source, opener, [photo]);
    assert.equal(get('photo-previous').hidden, true);
    assert.equal(get('photo-next').hidden, true);
    get('photo-viewer').emit('keydown', { key: 'ArrowRight' });
    const stage = get('photo-stage');
    stage.emit('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 300, clientY: 350 });
    stage.emit('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 350 });
    stage.emit('pointerup', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 350 });
    assert.equal(get('viewer-image').alt, '問題B');
    assert.equal(pending.length, 1, 'navigation must not reload or switch the single image');
    get('photo-close').emit('click');
    open(source, opener, [photo, { ...photo, alt: '写真2' }]);
    assert.equal(get('photo-previous').hidden, false);
    assert.equal(get('photo-next').hidden, false);
    get('photo-next').emit('click');
    assert.equal(get('viewer-image').alt, '写真2');
});
