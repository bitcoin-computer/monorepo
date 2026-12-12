# User content

Static host for the playground sandbox and for `render()` apps. The files are in `public/`. Embedders load `/sandbox.html` from this origin in an iframe with `sandbox="allow-scripts"`. The server does not run that code. The browser frame does.

The explorer sends class source here before it builds a transaction, and it shows an object's `render()` method in the App section of the object page. Point the explorer's `USER_CONTENT_ORIGIN` at this origin. The local value is `http://127.0.0.1:1040`.

## Run locally

From this directory:

```sh
npm start
```

The log line `user-content http://127.0.0.1:1040 listening on 1040` means it is up. The process listens on port 1040. `/` is not a page. Embedders request `/sandbox.html`. When `USER_CONTENT_ORIGIN` is unset, the content security policy origin is `http://127.0.0.1:1040`.

`npm start` does not read a `.env` file. The defaults are in `.env.example`. Export `PORT` or `USER_CONTENT_ORIGIN` to override them. `EMBEDDER_ORIGINS` is an optional space-separated list of pages allowed to frame this host. Leave the wallet origin out of that list.

## Self-hosting

In a workspace checkout, DNS, TLS, and Compose are in [stack/README.md](../../../stack/README.md).
