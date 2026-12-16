<div align="center">
  <h1>Bitcoin Computer User Content</h1>
  <p>
    The sandbox for app code
    <br />
    <a href="https://bitcoincomputer.io/">website</a> &#183; <a href="https://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

This package is the sandbox: a small web server that hosts the page where code written by app developers runs, so that code can never reach your wallet. The [explorer](../explorer/README.md) uses it for the code you paste into its Playground and for `render()`, the method an app object (a smart object with its own view) uses to draw itself. The code runs in your browser inside an isolated iframe on its own origin, and the server only sends the page. It starts with one command and needs no configuration for local development. Below you will find how to start it, its settings, and how the isolation works.

## Quick Start

From the monorepo folder:

```sh
cd packages/user-content && npm start
```

The server logs `user-content is listening on http://127.0.0.1:1040. Leave this terminal open while you use the explorer.` The explorer finds it there by default. To start the sandbox together with the node, the wallet, and the explorer, follow the [explorer quick start](../explorer/README.md#quick-start).

To check that it is up, run `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:1040/sandbox.html`. It prints `200`. The server has no page at `/`, only `/sandbox.html` and the files it loads.

## Configuration

`npm start` runs `node serve.mjs`, which reads these variables from the environment. An unset variable uses the default.

| Key | Role |
| --- | --- |
| `PORT` | Port. `USER_CONTENT_PORT` is the same setting. Default `1040`. |
| `USER_CONTENT_ORIGIN` | Public origin of the sandbox. Default `http://127.0.0.1:` plus the port. The explorer's `USER_CONTENT_ORIGIN` must match it. |
| `EMBEDDER_ORIGINS` | Optional. Space-separated origins allowed to show the sandbox in an iframe. Unset allows any site. `WALLET_ORIGIN`, when set, is always removed from the list. |
| `WALLET_ORIGIN` | Optional. When set, the sandbox page refuses to run when it is embedded by this origin. |

To run the sandbox on a public hostname, serve it over HTTPS on a domain of its own, separate from the wallet and the apps, set `USER_CONTENT_ORIGIN` to that origin, and set `EMBEDDER_ORIGINS` to the apps that use it.

## Security

The sandbox keeps app code away from the wallet and the page that embeds it.

- **Own origin.** The sandbox runs on an origin different from the wallet and the apps, and the browser keeps each origin's data apart.
- **Sandboxed iframe.** The explorer embeds the sandbox with `sandbox="allow-scripts"`, so the page gets an opaque origin and cannot read the explorer page or any stored data.
- **No network, no wallet.** The content security policy sets `connect-src` and `frame-src` to `'none'`, so app code cannot call the node or any other server, and cannot open the wallet in an iframe.
- **Why `unsafe-eval` is allowed.** The Playground and `render()` turn the class's source text into code with `new Function`. Chrome refuses to run `new Function` unless the policy allows `'unsafe-eval'`, so this host allows it. That is safe here because of the three rules above. The wallet page does not allow it.

The served files are in `public/`.

## Documentation

The [Bitcoin Computer documentation](https://docs.bitcoincomputer.io/) explains how to write smart contracts, how objects and modules work, and the full `Computer` API.

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## License

This software is licensed under the MIT License. See the [LICENSE.md](../../LICENSE.md) file.

This software includes patented technology (U.S. Patent Nos. 11,188,911 and 11,694,197 and related family members). The patented technology is currently available under free open terms for all uses. BCDB Inc. reserves the right to introduce paid commercial licensing terms in the future. Transactions created before 2026-06-15 are grandfathered. See [LEGAL.md](../../LEGAL.md) for details.
