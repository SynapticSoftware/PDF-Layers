/** Kinds of layer the list can show or leave out, in menu order. */
export const LAYER_FILTERS = [
  { key: 'locked', label: 'Locked' },
  { key: 'shared', label: 'Shared across pages' },
  { key: 'initiallyHidden', label: 'Initially hidden' },
  { key: 'design', label: 'Design layers' },
];

/** Every kind starts shown, so the list holds all of a page's layers. */
export const ALL_SHOWN = Object.fromEntries(LAYER_FILTERS.map(({ key }) => [key, true]));

/**
 * Records the layer kinds that are known as soon as a PDF opens, before the user changes anything.
 * @param {Iterable<[string, { visible: boolean, intent: string[] | null }]>} config The pdf.js layer settings.
 * @returns {{ initiallyHidden: { ids: Set<string> }, design: { ids: Set<string> } }}
 */
export function openingLayerKinds(config) {
  const groups = [...config];
  const idsWhere = (test) => ({ ids: new Set(groups.filter(([, group]) => test(group)).map(([id]) => id)) });
  return {
    initiallyHidden: idsWhere((group) => !group.visible),
    design: idsWhere((group) => !!group.intent?.includes('Design')),
  };
}

/**
 * Leaves out the layers whose kind the user has chosen not to show.
 * @param {Array<[string, object]>} layers A page's layers as [id, group] pairs.
 * @param {Record<string, { ids?: Set<string> }>} kinds The layer ids of each kind, where known.
 * @param {Record<string, boolean>} shown Whether each kind is shown.
 * @returns {Array<[string, object]>} The layers to list.
 */
export function listedLayers(layers, kinds, shown) {
  return layers.filter(([id]) => LAYER_FILTERS.every(({ key }) => shown[key] || !kinds[key]?.ids?.has(id)));
}
