import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundedView, zoomAt, pinchView, setupPhotoViewer } from '../new-year-quiz-2027/photo-viewer.js';

test('zoom keeps the point under the pointer fixed', () => {
    const original = { scale: 1.5, x: -40, y: 20 };
    const point = { x: 100, y: -50 };
    const result = zoomAt(original, 3, point);
    assert.equal((point.x - original.x) / original.scale, (point.x - result.x) / result.scale);
    assert.equal((point.y - original.y) / original.scale, (point.y - result.y) / result.scale);
});

test('panning is bounded by the scaled image and leaves fitting axes centered', () => {
    assert.deepEqual(boundedView({ scale: 2, x: 999, y: -999 }, { width: 400, height: 225 }, { width: 400, height: 700 }), { scale: 2, x: 200, y: 0 });
    assert.deepEqual(boundedView({ scale: 1, x: 90, y: 30 }, { width: 400, height: 225 }, { width: 400, height: 700 }), { scale: 1, x: 0, y: 0 });
});

test('pinch doubles the scale and follows movement of the two-finger midpoint', () => {
    const start = { view: { scale: 1, x: 0, y: 0 }, center: { x: 50, y: 20 }, distance: 100 };
    assert.deepEqual(pinchView(start, { x: 80, y: 40 }, 200), { scale: 2, x: -20, y: 0 });
    assert.deepEqual(pinchView(start, { x: 70, y: 30 }, 100), { scale: 1, x: 20, y: 10 });
});

test('zoom is restricted to 100–800 percent and excessive pinch stays finite', () => {
    assert.equal(zoomAt({ scale: 1, x: 0, y: 0 }, .1, { x: 0, y: 0 }).scale, 1);
    assert.equal(zoomAt({ scale: 2, x: 0, y: 0 }, 100, { x: 0, y: 0 }).scale, 8);
    const result = pinchView({ view: { scale: 2, x: 0, y: 0 }, center: { x: 0, y: 0 }, distance: 1 }, { x: 10, y: 20 }, 10000);
    assert.deepEqual(result, { scale: 8, x: 10, y: 20 });
});

test('touch handlers pinch, continue with one finger, double-tap once and restore focus on close', t => {
    class Element {
        constructor() {
            this.listeners = new Map(); this.style = {}; this.open = false; this.clientWidth = 400; this.clientHeight = 700; this.isConnected = true;
            const classes = new Set();
            this.classList = { add: name => classes.add(name), remove: name => classes.delete(name), toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name) };
        }
        addEventListener(type, listener) { this.listeners.set(type, [...(this.listeners.get(type) || []), listener]); }
        emit(type, event = {}) { for (const listener of this.listeners.get(type) || []) listener({ type, preventDefault() {}, ...event }); }
        getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 700 }; }
        setPointerCapture() {}
        focus() { this.focused = true; }
        closest() { return null; }
        showModal() { this.open = true; }
        close() { this.open = false; this.emit('close'); }
        removeAttribute(name) { delete this[name]; }
    }
    const ids = ['#photo-viewer', '#photo-stage', '#viewer-image', '#photo-zoom-in', '#photo-zoom-out', '#photo-zoom-reset', '#photo-close'];
    const elements = new Map(ids.map(id => [id, new Element()]));
    const previous = { document: globalThis.document, Image: globalThis.Image, ResizeObserver: globalThis.ResizeObserver };
    t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } });
    globalThis.document = { querySelector: id => elements.get(id), body: { style: { overflow: '' } } };
    globalThis.Image = class {};
    globalThis.ResizeObserver = class { observe() {} };
    const source = { naturalWidth: 6000, naturalHeight: 3368, alt: 'test', src: './thumb.jpg', dataset: { fullSrc: './full.webp' } };
    const opener = new Element();
    setupPhotoViewer()(source, opener);
    const stage = elements.get('#photo-stage'), image = elements.get('#viewer-image'), reset = elements.get('#photo-zoom-reset');
    const touch = (type, id, x, y = 350) => stage.emit(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y });
    touch('pointerdown', 1, 100);
    touch('pointerdown', 2, 300);
    touch('pointermove', 2, 400);
    assert.equal(reset.textContent, '150%');
    touch('pointermove', 1, 0);
    assert.equal(reset.textContent, '200%');
    touch('pointerup', 2, 400);
    touch('pointermove', 1, 50);
    assert.match(image.style.transform, /translate\(50px, 0px\) scale\(2\)/);
    touch('pointerup', 1, 50);
    reset.emit('click');
    for (let i = 0; i < 2; i++) { touch('pointerdown', 3, 200); touch('pointerup', 3, 200); }
    assert.equal(reset.textContent, '250%');
    stage.emit('dblclick', { clientX: 200, clientY: 350 });
    assert.equal(reset.textContent, '250%', 'compatibility dblclick must not undo a touch double-tap');
    elements.get('#photo-close').emit('click');
    assert.equal(elements.get('#photo-viewer').open, false);
    assert.equal(document.body.style.overflow, '');
    assert.equal(opener.focused, true);
});
