import * as pdfjs from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PNG_DPI, planRaster } from './export-size';
import { pageLayerIds, pngWithResolution } from './pdf-format';
export { saveLayered } from './pdf-format';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export function loadPdf(bytes) {
  const assets = new URL(import.meta.env.BASE_URL + 'pdf-assets/', document.baseURI);
  const assetUrl = (path) => new URL(path, assets).href;
  return pdfjs.getDocument({
    data: bytes.slice(),
    cMapUrl: assetUrl('cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: assetUrl('standard_fonts/'),
    wasmUrl: assetUrl('wasm/'),
    iccUrl: assetUrl('iccs/'),
    isEvalSupported: false,
    enableXfa: true,
  });
}

export async function layersForPage(page, config) {
  if (!config.getOrder()) return [];
  const pageIds = pageLayerIds(await page.getOperatorList(), pdfjs.OPS.beginMarkedContentProps);
  return Array.from(config).filter(([id]) => pageIds.has(id));
}

function canvasToPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The browser could not encode this page as an image.'));
    }, 'image/png');
  });
}

async function rasterize(page, config, sheet, dpi, limitPixels) {
  const viewport = page.getViewport({ scale: 1 });
  const plan = planRaster(viewport.width, viewport.height, sheet, dpi, limitPixels);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = plan.pixels;
  if (canvas.width * canvas.height > 100_000_000 || Math.max(canvas.width, canvas.height) > 32767) {
    throw new Error('This page is too large to export as an image. Choose a smaller size.');
  }
  const transform = [canvas.width / viewport.width, 0, 0, canvas.height / viewport.height, 0, 0];
  try {
    await page.render({
      canvas, viewport, transform, background: '#fff',
      optionalContentConfigPromise: Promise.resolve(config),
    }).promise;

    return {
      blob: await canvasToPng(canvas),
      width: plan.width,
      height: plan.height,
      reduced: plan.dpi < dpi,
    };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/**
 * Renders one page as a 300 dpi PNG, shrunk to fit the sheet size if it is larger.
 * @param {object} page The pdf.js page.
 * @param {object} config The layer visibility to render with.
 * @param {{ width: number, height: number }} sheet Largest output size in inches.
 * @returns {Promise<Blob>} The PNG, tagged with its print resolution.
 */
export async function savePng(page, config, sheet) {
  const { blob } = await rasterize(page, config, sheet, PNG_DPI, false);
  return pngWithResolution(new Uint8Array(await blob.arrayBuffer()), PNG_DPI);
}

/**
 * Builds a PDF of page images, each page shrunk to fit the sheet size if one is given and the page is larger.
 * @param {object} pdf The pdf.js document.
 * @param {object} config The layer visibility to render with.
 * @param {number | null} pageNumber One page to export, or null for all pages.
 * @param {{ width: number, height: number } | null} sheet Largest output page size in inches, or null to keep page sizes.
 * @param {number} dpi Requested image resolution.
 * @param {(number: number, total: number) => void} onProgress Called before each page.
 * @returns {Promise<{ bytes: Uint8Array, reduced: number }>} The PDF and how many pages got a lower resolution.
 */
export async function flattenPdf(pdf, config, pageNumber, sheet, dpi, onProgress) {
  const output = await PDFDocument.create();
  const first = pageNumber ?? 1;
  const last = pageNumber ?? pdf.numPages;
  let reduced = 0;
  for (let number = first; number <= last; number++) {
    onProgress(number - first + 1, last - first + 1);
    const page = await pdf.getPage(number);
    const raster = await rasterize(page, config, sheet, dpi, true);
    const pageImage = await output.embedPng(await raster.blob.arrayBuffer());
    const { width, height } = raster;
    output.addPage([width, height]).drawImage(pageImage, { x: 0, y: 0, width, height });
    if (raster.reduced) reduced++;
  }
  return { bytes: await output.save(), reduced };
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
