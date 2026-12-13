<div align="center">
  <h1>Bitcoin Computer User Content</h1>
  <p>
    The sandbox for untrusted code
    <br />
    <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

This package hosts the sandbox where untrusted code runs. That code is what you paste in the explorer Playground, and the `render()` method of an app object. An app object is an on-chain object whose class has a `render()` method. The sandbox is a separate origin from the wallet and the explorer, so that code cannot read either of them.

An origin is the scheme, host, and port of a page. The local sandbox origin is `http://127.0.0.1:1040`. The server does not run the code. The browser frame does.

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

From this directory:

```sh
npm start
```

The log line `user-content http://127.0.0.1:1040 listening on 1040` means it is up. Leave that terminal open.

There is no page at http://127.0.0.1:1040/. That URL answers with: `This host serves /sandbox.html for embedders. There is no page at /`. The explorer loads http://127.0.0.1:1040/sandbox.html in a frame.

```sh
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:1040/sandbox.html
```

That prints `200`.

Point the explorer's `USER_CONTENT_ORIGIN` at this origin. The local value is `http://127.0.0.1:1040`. The first-time walkthrough is in the [explorer README](../explorer/README.md#try-it-locally).

## Configuration

`npm start` does not read a `.env` file. The defaults are in `.env.example`. Export a variable to override it.

| Key | Role |
| --- | --- |
| `PORT` | Port. Default `1040`. |
| `USER_CONTENT_ORIGIN` | Origin this host publishes. Default `http://127.0.0.1:1040`. |
| `EMBEDDER_ORIGINS` | Optional. Space-separated origins allowed to frame this host. Leave the wallet origin out. |
| `WALLET_ORIGIN` | Optional. When set, the sandbox page refuses a frame whose referrer is this origin. |

When `EMBEDDER_ORIGINS` is unset, `frame-ancestors` is `*`. When it is set, the wallet origin is left out of that list.

## Security and deployment

The frame is served with `sandbox="allow-scripts"` by the embedder. Its content security policy allows `unsafe-eval` on this host only, because the frame runs user code with `new Function`. `connect-src` and `frame-src` are `'none'`, so the sandbox cannot call the node or frame the wallet. The files are in `public/`. The server only sends those files.

In a workspace checkout, DNS, TLS, and Compose are in the workspace's stack/README.md.

## Documentation

Have a look at the [documentation](https://docs.bitcoincomputer.io/).

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## License

This software is licensed under the MIT License. See the [LICENSE.md](../../LICENSE.md) file.

This software includes patented technology that requires payment for use on mainnet or production environments. Please review the [LEGAL.md](../../LEGAL.md) file for details on patent usage and payment requirements.
