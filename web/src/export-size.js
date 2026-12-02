export const PNG_DPI = 300;

const POINTS_PER_INCH = 72;
// Flattened PDFs embed every page image, so each one stays well under the
// canvas limit to keep multi-page exports within the browser's memory.
const MAX_FLATTENED_PIXELS = 32_000_000;
const MAX_FLATTENED_SIDE = 12_000;

/** Sheet sizes a raster export can be fitted to, largest first, in inches (short side first). */
export const EXPORT_SIZES = [
  { name: 'Arch D', width: 24, height: 36 },
  { name: 'Arch C', width: 18, height: 24 },
  { name: 'Arch B', width: 12, height: 18 },
  { name: 'Arch A', width: 9, height: 12 },
];

const NAMED_SIZES = [
  ...EXPORT_SIZES,
  { name: 'Arch E1', width: 30, height: 42 },
  { name: 'Arch E', width: 36, height: 48 },
  { name: 'Letter', width: 8.5, height: 11 },
  { name: 'Legal', width: 8.5, height: 14 },
  { name: 'Tabloid', width: 11, height: 17 },
  { name: 'ANSI C', width: 17, height: 22 },
  { name: 'ANSI D', width: 22, height: 34 },
  { name: 'ANSI E', width: 34, height: 44 },
  { name: 'A4', width: 8.27, height: 11.69 },
  { name: 'A3', width: 11.69, height: 16.54 },
  { name: 'A2', width: 16.54, height: 23.39 },
  { name: 'A1', width: 23.39, height: 33.11 },
  { name: 'A0', width: 33.11, height: 46.81 },
];

const inches = (points) => points / POINTS_PER_INCH;
const sides = (width, height) => [Math.min(width, height), Math.max(width, height)];

/**
 * Names the standard sheet size of a page, in either orientation.
 * @param {number} width Page width in points.
 * @param {number} height Page height in points.
 * @returns {string | null} The sheet name, or null for a custom size.
 */
export function sheetName(width, height) {
  const [short, long] = sides(inches(width), inches(height));
  // PDF producers round sheet sizes to whole points, so allow a small difference.
  const match = NAMED_SIZES.find((size) =>
    Math.abs(size.width - short) < 0.05 && Math.abs(size.height - long) < 0.05);
  return match?.name ?? null;
}

/**
 * Works out the size of a page image: the page is shrunk to fit inside the sheet, if one is
 * given, keeping its proportions, and never enlarged.
 * @param {number} width Page width in points.
 * @param {number} height Page height in points.
 * @param {{ width: number, height: number } | null} sheet Largest allowed size in inches, or null to keep the page size.
 * @param {number} dpi Requested image resolution.
 * @param {boolean} limitPixels Lower the resolution of very large images, as flattened PDFs need.
 * @returns {{ width: number, height: number, pixels: [number, number], dpi: number }}
 *   Output size in points, image size in pixels, and the resolution used.
 */
export function planRaster(width, height, sheet, dpi, limitPixels) {
  const [short, long] = sides(width, height);
  const fit = sheet ? Math.min(1, sheet.width * POINTS_PER_INCH / short, sheet.height * POINTS_PER_INCH / long) : 1;
  const outWidth = width * fit;
  const outHeight = height * fit;
  const outDpi = limitPixels ? Math.min(
    dpi,
    Math.sqrt(MAX_FLATTENED_PIXELS / (inches(outWidth) * inches(outHeight))),
    MAX_FLATTENED_SIDE / inches(Math.max(outWidth, outHeight)),
  ) : dpi;
  return {
    width: outWidth,
    height: outHeight,
    pixels: [
      Math.max(1, Math.round(inches(outWidth) * outDpi)),
      Math.max(1, Math.round(inches(outHeight) * outDpi)),
    ],
    dpi: outDpi,
  };
}
