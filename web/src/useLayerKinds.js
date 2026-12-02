import { useEffect, useState } from 'react';

const pdfTools = () => import('./pdf-browser');

/**
 * Finds which layers are locked and which appear on more than one page. Both need more than the
 * current page, so they are worked out in the background after the PDF opens.
 * @param {object | null} session The open PDF.
 * @returns {Record<string, { ids?: Set<string>, pageCounts?: Map<string, number>, note?: string }> | null}
 *   The ids of each layer kind, or a note while they are being found or when they cannot be.
 *   Shared layers also carry how many pages each layer is on.
 */
export function useLayerKinds(session) {
  const [found, setFound] = useState({ session: null });

  useEffect(() => {
    if (!session) return;
    let current = true;
    const update = (key, value) => {
      if (current) setFound((previous) => ({ ...previous, [key]: value }));
    };
    setFound({ session, shared: { note: 'Checking pages…' }, locked: { note: 'Checking…' } });

    async function findShared() {
      try {
        const { layersForPage } = await pdfTools();
        const pageCounts = new Map();
        for (let number = 1; number <= session.pdf.numPages; number++) {
          let layers = session.layers.get(number);
          if (!layers) {
            const page = await session.pdf.getPage(number);
            layers = await layersForPage(page, session.config);
            session.layers.set(number, layers);
            // Reading layers keeps the page's drawing instructions in memory; a large drawing set
            // would otherwise hold every page's at once.
            page.cleanup();
          }
          if (!current) return;
          for (const [id] of layers) pageCounts.set(id, (pageCounts.get(id) ?? 0) + 1);
        }
        const shared = [...pageCounts].filter(([, count]) => count > 1).map(([id]) => id);
        update('shared', { ids: new Set(shared), pageCounts });
      } catch (error) {
        // Opening another PDF destroys this one, which ends the scan with an error.
        if (!current) return;
        console.error('[useLayerKinds] finding shared layers', error);
        update('shared', { note: 'Could not check every page' });
      }
    }

    const worker = new Worker(new URL('./locked-layers-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) {
        console.error('[useLayerKinds] reading locked layers', data.error);
        update('locked', { note: 'Could not be read' });
      } else {
        update('locked', data.ids ? { ids: data.ids } : { note: 'Not available for encrypted PDFs' });
      }
    };
    worker.onerror = (event) => {
      console.error('[useLayerKinds] locked layer worker failed', event);
      update('locked', { note: 'Could not be read' });
    };
    // The worker gets a copy: transferring the bytes would empty the ones layered export needs.
    worker.postMessage(session.bytes.slice());

    void findShared();
    return () => {
      current = false;
      worker.terminate();
    };
  }, [session]);

  if (!session || found.session !== session) return null;
  return { ...session.kinds, shared: found.shared, locked: found.locked };
}
