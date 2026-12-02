# PDF Layers for the browser

A React app for previewing optional PDF layers and downloading the visible result. PDF files selected by the user are read and processed locally in the browser.

- Open or drop a PDF and use the layer list for the current page. A shared layer has the same setting wherever it appears in the PDF.
- Icons in the layer list mark locked layers and layers used on more than one page. The settings menu above the list can hide locked, shared, initially hidden and Design layers from the list.
- Download one page or all pages as a flattened or layered PDF. A flattened PDF uses page images. A layered PDF keeps original page content with the chosen default layer visibility.
- Download the current page as a 300 dpi PNG. The export panel shows the page size with its sheet name (for example Arch E) and the size of the export. Pages larger than the chosen max size (Arch D by default) are shrunk to fit it, keeping their proportions; smaller pages keep their size. Choose a smaller max size for a smaller image. Flattened PDFs use the same max size.
- Password-protected PDFs can be opened for preview and image export. Layered export requires an unencrypted source PDF.

## Run from source

```sh
npm ci
npm run dev
```

Run `npm test` for the PDF format checks. Run `npm run build` to create the deployable static site in `dist/`.
