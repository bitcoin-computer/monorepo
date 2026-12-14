# User content

Static host for the playground sandbox and for `render()` apps. Embedders load `/sandbox.html` from `USER_CONTENT_ORIGIN` in an iframe with `sandbox="allow-scripts"`.

The hostname is not in this package. Operators set `USER_CONTENT_ORIGIN`. See the stack notes for DNS, TLS, and self-hosting.

`npm start` serves the `public` directory. The CSP is in `src/csp.mjs`.
