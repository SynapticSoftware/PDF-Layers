import { lockedLayerIds } from './pdf-format';

// pdf-lib parses the whole PDF to reach the locked list, which can take seconds on a large
// drawing set, so it runs here instead of freezing the page.
self.onmessage = async ({ data: bytes }) => {
  try {
    self.postMessage({ ids: await lockedLayerIds(bytes) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
