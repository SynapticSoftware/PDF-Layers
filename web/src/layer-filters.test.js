import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_SHOWN, listedLayers, openingLayerKinds } from './layer-filters.js';

const groups = [
  ['1R', { visible: true, intent: ['View'] }],
  ['2R', { visible: false, intent: ['View'] }],
  ['3R', { visible: true, intent: ['View', 'Design'] }],
  ['4R', { visible: true, intent: null }],
];

test('opening kinds record initially hidden and Design layers', () => {
  const kinds = openingLayerKinds(groups);
  assert.deepEqual([...kinds.initiallyHidden.ids], ['2R']);
  assert.deepEqual([...kinds.design.ids], ['3R']);
});

test('the list leaves out only the kinds the user hides', () => {
  const kinds = { ...openingLayerKinds(groups), locked: { ids: new Set(['4R']) }, shared: { note: 'Checking pages…' } };
  const ids = (shown) => listedLayers(groups, kinds, { ...ALL_SHOWN, ...shown }).map(([id]) => id);
  assert.deepEqual(ids({}), ['1R', '2R', '3R', '4R']);
  assert.deepEqual(ids({ initiallyHidden: false, design: false }), ['1R', '4R']);
  assert.deepEqual(ids({ locked: false }), ['1R', '2R', '3R']);
  assert.deepEqual(ids({ shared: false }), ['1R', '2R', '3R', '4R']);
});
