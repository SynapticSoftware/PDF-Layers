import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPORT_SIZES, planRaster, sheetName } from './export-size.js';

const [archD, archC] = EXPORT_SIZES;
const inch = 72;

test('pages are named by sheet size in either orientation', () => {
  assert.equal(sheetName(612, 792), 'Letter');
  assert.equal(sheetName(48 * inch, 36 * inch), 'Arch E');
  assert.equal(sheetName(595, 842), 'A4');
  assert.equal(sheetName(100, 100), null);
});

test('pages within the max size keep their size and pixels', () => {
  assert.deepEqual(planRaster(612, 792, archD, 300, false), { width: 612, height: 792, pixels: [2550, 3300], dpi: 300 });
  assert.deepEqual(planRaster(96, 144, archD, 300, false).pixels, [400, 600]);
  assert.deepEqual(planRaster(24 * inch, 36 * inch, archD, 300, false).pixels, [7200, 10800]);
});

test('larger pages shrink to fit the max size and keep their proportions', () => {
  const portrait = planRaster(36 * inch, 48 * inch, archD, 300, false);
  assert.deepEqual([portrait.width / inch, portrait.height / inch], [24, 32]);
  assert.deepEqual(portrait.pixels, [7200, 9600]);
  const landscape = planRaster(48 * inch, 36 * inch, archD, 300, false);
  assert.deepEqual(landscape.pixels, [9600, 7200]);
  assert.deepEqual(planRaster(24 * inch, 36 * inch, archC, 300, false).pixels, [4800, 7200]);
});

test('flattened PDF pages lower their resolution only when the image would be too large', () => {
  assert.equal(planRaster(24 * inch, 36 * inch, archD, 150, true).dpi, 150);
  const large = planRaster(24 * inch, 36 * inch, archD, 600, true);
  assert.equal(large.dpi, Math.sqrt(32_000_000 / (24 * 36)));
  assert.deepEqual(large.pixels, [Math.round(24 * large.dpi), Math.round(36 * large.dpi)]);
  assert.deepEqual([large.width / inch, large.height / inch], [24, 36]);
});

test('without a sheet the page keeps its size', () => {
  const plan = planRaster(36 * inch, 48 * inch, null, 150, false);
  assert.deepEqual([plan.width / inch, plan.height / inch], [36, 48]);
  assert.deepEqual(plan.pixels, [5400, 7200]);
});
