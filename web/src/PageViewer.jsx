import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Scan, ZoomIn, ZoomOut } from 'lucide-react';

const PADDING = 20;
const MAX_ZOOM = 16;
const ZOOM_STEP = 1.25;
const RENDER_DELAY = 150;
// iOS Safari refuses larger canvases. Past this size the whole page stays at this resolution
// and only the visible area is drawn sharper, on the detail canvas.
const MAX_CANVAS_PIXELS = 16_777_216;

const clampZoom = (zoom) => Math.min(MAX_ZOOM, Math.max(1, zoom));
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

/** Draws a page off screen, then copies it to the target so the old drawing stays until the new one is ready. */
function draw({ page, config, viewport, width, height, target, onError }) {
  const buffer = document.createElement('canvas');
  buffer.width = width;
  buffer.height = height;
  const task = page.render({
    canvas: buffer, viewport, background: '#ffffff',
    optionalContentConfigPromise: Promise.resolve(config),
  });
  const done = task.promise.then(() => {
    target.width = width;
    target.height = height;
    target.getContext('2d').drawImage(buffer, 0, 0);
    return true;
  }, (error) => {
    if (error.name !== 'RenderingCancelledException') {
      console.error('[PageViewer] render failed', error);
      onError('This page could not be previewed. ' + error.message);
    }
    return false;
  }).finally(() => { buffer.width = buffer.height = 0; });
  return { cancel: () => task.cancel(), done };
}

/**
 * Shows one PDF page fitted to the available space, with zoom and scrolling.
 * @param {{ page: object, config: object, revision: number, onError: (message: string) => void }} props
 */
export function PageViewer({ page, config, revision, onError }) {
  const scroller = useRef(null);
  const sheet = useRef(null);
  const base = useRef(null);
  const detail = useRef(null);
  const zoomRef = useRef(1);
  const anchor = useRef(null);
  const pan = useRef(null);
  const drawnBase = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [size, setSize] = useState(null);
  const [panning, setPanning] = useState(false);

  const original = page.getViewport({ scale: 1 });
  const fit = size && Math.min(
    (size.width - 2 * PADDING) / original.width, (size.height - 2 * PADDING) / original.height);
  const scale = fit > 0 ? fit * zoom : 0;
  const baseScale = (dpr) => Math.min(scale * dpr, Math.sqrt(MAX_CANVAS_PIXELS / (original.width * original.height)));

  function zoomTo(next, point) {
    const zoomed = clampZoom(next);
    if (zoomed === zoomRef.current || !sheet.current) return;
    const view = scroller.current.getBoundingClientRect();
    const sheetBox = sheet.current.getBoundingClientRect();
    const x = point?.clientX ?? view.left + view.width / 2;
    const y = point?.clientY ?? view.top + view.height / 2;
    // Remember which part of the page is under the pointer so it stays there after zooming.
    anchor.current = { x, y, fx: (x - sheetBox.left) / sheetBox.width, fy: (y - sheetBox.top) / sheetBox.height };
    zoomRef.current = zoomed;
    setZoom(zoomed);
  }

  useLayoutEffect(() => {
    const point = anchor.current;
    if (!point) return;
    anchor.current = null;
    const sheetBox = sheet.current.getBoundingClientRect();
    scroller.current.scrollLeft += sheetBox.left + point.fx * sheetBox.width - point.x;
    scroller.current.scrollTop += sheetBox.top + point.fy * sheetBox.height - point.y;
  }, [zoom]);

  useEffect(() => {
    const element = scroller.current;
    const observer = new ResizeObserver(([box]) => {
      const { width, height } = box.contentRect;
      setSize((current) => current?.width === width && current?.height === height ? current : { width, height });
    });
    observer.observe(element);
    // A trackpad pinch arrives as a wheel event with ctrlKey set. React's wheel listener is
    // passive, so it cannot stop the browser zooming the whole window.
    const onWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
      zoomTo(zoomRef.current * Math.exp(-delta * 0.002), event);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener('wheel', onWheel);
    };
  }, []);

  useEffect(() => {
    if (!scale) return;
    const target = baseScale(pixelRatio());
    if (drawnBase.current?.scale === target && drawnBase.current.revision === revision) return;
    let task = null;
    // While zooming, the browser stretches the last drawing; redraw once zooming pauses.
    const timer = setTimeout(() => {
      const viewport = page.getViewport({ scale: target });
      task = draw({
        page, config, viewport, target: base.current, onError,
        width: Math.ceil(viewport.width), height: Math.ceil(viewport.height),
      });
      task.done.then((drawn) => { if (drawn) drawnBase.current = { scale: target, revision }; });
    }, drawnBase.current ? RENDER_DELAY : 0);
    return () => {
      clearTimeout(timer);
      task?.cancel();
    };
  }, [page, config, revision, scale, onError]);

  useEffect(() => {
    const canvas = detail.current;
    canvas.hidden = true;
    const dpr = pixelRatio();
    if (!scale || baseScale(dpr) >= scale * dpr) return;
    let task = null;
    let timer = null;
    const drawVisible = () => {
      const view = scroller.current.getBoundingClientRect();
      const sheetBox = sheet.current.getBoundingClientRect();
      const left = Math.floor(Math.max(0, view.left - sheetBox.left) * dpr);
      const top = Math.floor(Math.max(0, view.top - sheetBox.top) * dpr);
      const right = Math.ceil(Math.min(sheetBox.width, view.right - sheetBox.left) * dpr);
      const bottom = Math.ceil(Math.min(sheetBox.height, view.bottom - sheetBox.top) * dpr);
      if (right <= left || bottom <= top) return;
      task = draw({
        page, config, target: canvas, onError,
        viewport: page.getViewport({ scale: scale * dpr, offsetX: -left, offsetY: -top }),
        width: right - left, height: bottom - top,
      });
      task.done.then((drawn) => {
        if (!drawn) return;
        Object.assign(canvas.style, {
          left: left / dpr + 'px', top: top / dpr + 'px',
          width: (right - left) / dpr + 'px', height: (bottom - top) / dpr + 'px',
        });
        canvas.hidden = false;
      });
    };
    const schedule = () => {
      task?.cancel();
      clearTimeout(timer);
      timer = setTimeout(drawVisible, RENDER_DELAY);
    };
    schedule();
    const element = scroller.current;
    element.addEventListener('scroll', schedule, { passive: true });
    return () => {
      element.removeEventListener('scroll', schedule);
      clearTimeout(timer);
      task?.cancel();
    };
  }, [page, config, revision, scale, onError]);

  function endPan() {
    pan.current = null;
    setPanning(false);
  }

  return <>
    <div ref={scroller} tabIndex={0}
      className={'page-scroll' + (zoom > 1 ? ' zoomed' : '') + (panning ? ' panning' : '')}
      aria-label="Page preview. Press plus or minus to zoom, 0 to fit."
      onKeyDown={(event) => {
        const next = { '+': zoom * ZOOM_STEP, '=': zoom * ZOOM_STEP, '-': zoom / ZOOM_STEP, '0': 1 }[event.key];
        if (next === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        zoomTo(next);
      }}
      onPointerDown={(event) => {
        // Touch already scrolls natively; a press on the scrollbar itself targets the scroller.
        if (event.pointerType !== 'mouse' || event.button !== 0 || zoom === 1
          || event.target === event.currentTarget) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const { scrollLeft, scrollTop } = event.currentTarget;
        pan.current = { x: event.clientX, y: event.clientY, scrollLeft, scrollTop };
        setPanning(true);
      }}
      onPointerMove={(event) => {
        if (!pan.current) return;
        event.currentTarget.scrollLeft = pan.current.scrollLeft - (event.clientX - pan.current.x);
        event.currentTarget.scrollTop = pan.current.scrollTop - (event.clientY - pan.current.y);
      }}
      onPointerUp={endPan} onPointerCancel={endPan}>
      <div className="page-sizer" style={{ padding: PADDING }}>
        <div ref={sheet} className="page-sheet"
          style={{ width: original.width * scale, height: original.height * scale }}>
          <canvas ref={base} role="img" aria-label={'PDF page ' + page.pageNumber} />
          <canvas ref={detail} className="page-detail" aria-hidden="true" hidden />
        </div>
      </div>
    </div>
    <div className="zoom-controls" role="toolbar" aria-label="Zoom">
      <button className="button icon-button text-button" disabled={zoom === 1}
        aria-label="Zoom out" title="Zoom out" onClick={() => zoomTo(zoom / ZOOM_STEP)}>
        <ZoomOut size={17} aria-hidden="true" />
      </button>
      <span className="zoom-level" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <button className="button icon-button text-button" disabled={zoom === MAX_ZOOM}
        aria-label="Zoom in" title="Zoom in" onClick={() => zoomTo(zoom * ZOOM_STEP)}>
        <ZoomIn size={17} aria-hidden="true" />
      </button>
      <button className="button icon-button text-button" disabled={zoom === 1}
        aria-label="Fit page" title="Fit page" onClick={() => zoomTo(1)}>
        <Scan size={17} aria-hidden="true" />
      </button>
    </div>
  </>;
}
