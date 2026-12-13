<div align="center">
  <h1>Bitcoin Computer User Content</h1>
  <p>
    The sandbox for untrusted code
    <br />
    <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

This package hosts the sandbox, a separate page where code written by app developers runs, so that code cannot read the wallet or the explorer. A smart object is an on-chain instance of a class. An app object is a smart object whose class has a `render()` method that draws its own view. That `render()` method, and the code you paste into the explorer Playground, both run in this sandbox. The browser runs that code, and this server only sends the page. The local address is `http://127.0.0.1:1040`.

## Prerequisites

You need to have [git](https://www.git-scm.com/) and [node.js](https://nodejs.org/) installed.

## Installation

Follow the instructions below to install the [Bitcoin Computer Monorepo](https://github.com/bitcoin-computer/monorepo).

<font size=1>

```sh
# Download the monorepo
git clone https://github.com/bitcoin-computer/monorepo.git

# Move into monorepo folder
cd monorepo

# Install the dependencies
npm install

# Move to the package
cd packages/user-content
```

</font>

## Usage

From `packages/user-content`:

1. `npm start`
2. `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:1040/sandbox.html`

The first command logs `user-content http://127.0.0.1:1040 listening on 1040`. Leave that terminal open. The second prints `200`. The explorer loads `http://127.0.0.1:1040/sandbox.html`. Opening `http://127.0.0.1:1040/` answers that this host serves `/sandbox.html` and has no page at `/`. Set the explorer's `USER_CONTENT_ORIGIN` to `http://127.0.0.1:1040`. The first-time walkthrough is in the [explorer README](../explorer/README.md#try-it-locally).

## Configuration

`npm start` runs `node serve.mjs`, which reads these variables from the environment. An unset variable uses the default.

| Key | Role |
| --- | --- |
| `PORT` | Listen port. `USER_CONTENT_PORT` is the same setting. Default `1040`. |
| `USER_CONTENT_ORIGIN` | Origin this host publishes. Default `http://127.0.0.1:` plus the port. |
| `EMBEDDER_ORIGINS` | Optional. Space-separated origins allowed to embed this host. Leave the wallet origin out. |
| `WALLET_ORIGIN` | Optional. When set, the sandbox page refuses an embedder whose referrer is this origin. |

`frame-ancestors` is the list of sites allowed to put this page in an iframe. When `EMBEDDER_ORIGINS` is unset, that list is `*`. When it is set, the wallet origin is left out.

## Security and deployment

The explorer embeds the sandbox in an iframe with `sandbox="allow-scripts"`. The content security policy allows `'unsafe-eval'` on this host, because the Playground and `render()` call `new Function` and Chrome blocks that without it, while `connect-src` and `frame-src` stay `'none'` so the sandbox cannot call the node or embed the wallet. The files are in `public/`.

How to publish this sandbox on a public hostname, including DNS, TLS, and Compose, is written in the private deployment repository.

## Documentation

Have a look at the [documentation](https://docs.bitcoincomputer.io/).

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## License

This software is licensed under the MIT License. See the [LICENSE.md](../../LICENSE.md) file.

This software includes patented technology that requires payment for use on mainnet or production environments. Please review the [LEGAL.md](../../LEGAL.md) file for details on patent usage and payment requirements.
