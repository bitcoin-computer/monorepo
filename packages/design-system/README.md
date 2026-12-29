<div align="center">
  <h1>Bitcoin Computer Design System</h1>
  <p>
    Brand book and machine-readable design system, v1.0.0 (2026-09-22)
    <br />
    <a href="https://www.bitcoincomputer.io/">website</a> &#183; <a href="https://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

[`index.html`](./index.html) is the brand book for people and the specification for build tools. Nothing in that file is loaded from the network. Logo files are embedded in it. [`assets/`](./assets) holds the logo, the palette, and the illustrations as ordinary files.

The specification inside the file is version 1.0.0, dated 2026-09-22. The `package.json` version follows the monorepo release.

## Where the data is

| Location                  | Contents                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `script#bc-design-system` | The specification, as JSON. If the prose and the JSON disagree, the JSON wins.                                        |
| `style#bc-fonts`          | `@font-face` rules for Formular Regular, Italic, Bold, and Mono. Used to display this page. Not a downloadable asset. |
| `style#bc-tokens`         | Colors, roles, spacing, radius, and layout, for light and dark                                                        |
| `style#bc-components`     | Reference component CSS. Class prefix `bc-`                                                                           |
| `style#bc-book`           | Styles for this document only                                                                                         |
| `[data-asset]`            | Previews and download links for each embedded asset                                                                   |

Parse the JSON with `document.getElementById('bc-design-system').textContent`. Without a DOM, take the text from the end of the opening `script` tag whose id is `bc-design-system` up to the next `</script>`.

## Preview

Open `index.html` in a browser, or from this directory:

```sh
npm start
```

Then open [http://127.0.0.1:4174](http://127.0.0.1:4174).

## Component preview

shadcn/ui components live in `src/` and are themed from the tokens in `script#bc-design-system`. The preview includes button, badge, card, dialog, input, label, select, dropdown menu, separator, sheet, and toast. The brand book file is unchanged.

```sh
npm install
npm run dev
```

Then open [http://127.0.0.1:5173](http://127.0.0.1:5173). `npm run build` typechecks and writes the preview to `dist/`.

## Brand files

| Folder                             | Contents                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`assets/logo`](./assets/logo)     | Wordmark and mark, in blue, black, and white. SVG, PNG, and PDF.                                                                                 |
| [`assets/aliens`](./assets/aliens) | The glyph illustrations, as PNG.                                                                                                                 |
| [`assets/colors`](./assets/colors) | The palette the tokens are built from. Every swatch on the sheet is in the JSON. The JSON also has the derived tints and the dark-mode surfaces. |
| [`assets/social`](./assets/social) | The X header and the Open Graph image.                                                                                                           |

## Using it from another package

The [website](../website) copies `#bc-fonts`, `#bc-tokens`, and `#bc-components` into its own `index.html`. Those three blocks are the shared system. Page layout stays in the page.

Product pages pick colors by role (`tokens.roles`), use the type scale, and follow `rules.do`, `rules.dont`, and `rules.website` in the JSON. Ready-to-paste CSS, a Tailwind config, and a flowbite-react theme are in `code`.

## License

This software is licensed under the MIT License. See the [LICENSE.md](./LICENSE.md) file.

This software includes patented technology (U.S. Patent Nos. 11,188,911 and 11,694,197 and related family members). The patented technology is currently available under free open terms for all uses. BCDB Inc. reserves the right to introduce paid commercial licensing terms in the future. Transactions created before 2026-06-15 are grandfathered. See [LEGAL.md](./LEGAL.md) for details.
