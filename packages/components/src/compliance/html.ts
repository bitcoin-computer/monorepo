import { BLOCK_BODY, BLOCK_TITLE, DATASET_ATTRIBUTION, DATASET_URL } from './copy'

/** Full document for a blocked IP. No scripts and no account data. */
export function blockPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${BLOCK_TITLE}</title>
<style>
  body { margin: 0; background: #fff; color: #1a1a1a; font: 18px/1.5 Georgia, serif; }
  main { max-width: 36rem; margin: 4rem auto; padding: 0 1.25rem; }
  h1 { font-size: 1.75rem; line-height: 1.3; font-weight: 600; }
  a { color: inherit; }
</style>
</head>
<body>
<main>
  <h1>${BLOCK_TITLE}</h1>
  <p>${BLOCK_BODY}</p>
  <p><a href="${DATASET_URL}">${DATASET_ATTRIBUTION}</a></p>
</main>
</body>
</html>
`
}
