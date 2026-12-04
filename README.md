<p align="center">
  <img src="./overlay/logo.png" alt="FlashReq" width="96">
</p>

<h1 align="center">FlashReq</h1>

<p align="center">
  An API testing overlay that runs directly in your application's browser.
  Automatically discover endpoints from source code or OpenAPI specifications.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/flashreq"><img src="https://img.shields.io/npm/v/flashreq.svg" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/flashreq"><img src="https://img.shields.io/npm/dm/flashreq.svg" alt="npm downloads"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/npm/l/flashreq.svg" alt="license"></a>
  <img src="https://img.shields.io/node/v/flashreq" alt="node version">
</p>

## Overview

FlashReq adds a Postman-like testing panel on top of the application you are developing. Start FlashReq, open your application through the FlashReq URL, select an endpoint, configure the parameters, and send requests.

- Zero-config setup for popular frameworks
- Source code scanning across multiple languages
- Automatic OpenAPI/Swagger discovery
- Live request recording with `fetch` and `XMLHttpRequest`
- Local history and Bearer token storage
- Optional server relay for bypassing browser CORS restrictions
- WebSocket and HMR forwarding through a reverse proxy
- No additional runtime dependencies

## Requirements

- Node.js 18 or newer
- An application running locally

## Installation

Run without permanently installing the package:

```bash
npx flashreq
```

Install it as a development dependency:

```bash
npm install --save-dev flashreq
npx flashreq
```

Install it globally:

```bash
npm install --global flashreq
flashreq --help
```

## Quick Start

1. Start your application as usual.
2. Run FlashReq from the project source directory.
3. Open the FlashReq URL printed in the terminal.
4. Click the **FlashReq** button in the lower-right corner or press `Ctrl+Shift+E`.

```bash
# Automatically detect a running application
npx flashreq

# Specify the target, source directory, and FlashReq port
npx flashreq --target http://localhost:3000 --dir . --port 4000

# Use an application port
npx flashreq --target 8080

# Add a global prefix, for example for NestJS
npx flashreq --target 3000 --prefix /api

# Run the package directly from a local checkout
node bin/flashreq.js --target 3000 --dir .
```

By default, FlashReq checks the following application ports:

```text
3000, 3001, 5173, 4200, 8000, 8080, 5000, 8888, 9000, 4321
```

If multiple ports are active, use `--target` to select the intended application.

## CLI Options

| Option | Short form | Default | Description |
|---|---|---|---|
| `--target` | `-t` | Automatic detection | Target application URL or port |
| `--dir` | `-d` | Current directory | Project source directory to scan |
| `--port` | `-p` | `4000` | Port used by FlashReq |
| `--prefix` | - | Empty | Global endpoint prefix, for example `/api` |
| `--help` | `-h` | - | Show CLI help |

## Endpoint Sources

FlashReq combines endpoints from multiple sources:

| Source | Description |
|---|---|
| OpenAPI/Swagger | Searches common document paths such as `/openapi.json`, `/swagger.json`, `/v3/api-docs`, and `/docs-json` |
| Source scan | Reads route patterns from JavaScript, Python, PHP, Go, and Java frameworks |
| Live requests | Records `fetch` and `XMLHttpRequest` calls made while using the page |
| History | Stores up to 25 recently submitted requests |

OpenAPI endpoints replace matching scan results so that request bodies and operation summaries can be used.

## Supported Frameworks

Source scanning currently supports common patterns for:

- Express, Fastify, Hono, and Koa Router
- NestJS
- Next.js App Router and `pages/api`
- FastAPI and Flask
- Django
- Laravel
- Gin, Chi, Echo, and `net/http`
- Spring

FlashReq can also discover APIs through OpenAPI/Swagger documents exposed by the target application.

## Panel Features

- Choose `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, or `OPTIONS`
- Edit URLs, headers, bodies, and path parameters directly
- Enter values for dynamic parameters such as `{id}`
- Add a Bearer token or Authorization header
- View status, response time, headers, and response body
- Copy requests in cURL format
- Enable **via server** to bypass browser CORS restrictions
- Create a new request manually
- Search endpoints by method, path, summary, or file name

## Library Usage

FlashReq also exports the `start` function:

```js
const { start } = require('flashreq');

async function main() {
  const server = await start({
    target: 'http://localhost:3000',
    port: 4000,
    dir: process.cwd(),
    prefix: '/api'
  });

  console.log(server.url);
  console.log(await server.endpoints(true));
}

main();
```

Stop the server with:

```js
server.server.close();
```

## How It Works

FlashReq starts a local reverse proxy that forwards application requests to the target:

```text
Browser -> http://localhost:4000 -> target application
```

For HTML responses, FlashReq injects one overlay script. The overlay uses `Shadow DOM`, preventing panel styles from conflicting with the application's CSS.

For normal requests, cookies and sessions follow the FlashReq origin. For cross-origin requests, enable **via server** so that Node.js sends the request and browser CORS restrictions do not apply.

## Important Notes

- Use FlashReq only for local development.
- Do not expose the FlashReq port to the internet or a production network.
- The application origin becomes `http://localhost:<port>`. Application local storage is not shared with the previous target origin, so you may need to sign in once again.
- CSP and `X-Frame-Options` headers are removed from proxied responses. `Secure` and `Domain` cookie attributes are adjusted so they can be used over local HTTP.
- The source scanner uses pattern matching rather than complete source-tree analysis. Dynamic routes, nested mounts, or framework-specific patterns may be missed.
- For the most accurate integration, expose an OpenAPI/Swagger document or add scanning patterns in `src/scanner.js`.

## Alternative Integration

If you do not want to use the reverse proxy, FlashReq can be loaded as a script in the target page while the FlashReq server is running:

```html
<script
  src="http://localhost:4000/__flashreq/overlay.js"
  data-flashreq
></script>
```

In this mode, FlashReq internal endpoints enable CORS. However, cookies, sessions, and HMR follow the behavior of the original application origin.

## Contributing

```bash
git clone https://github.com/kraadev/flashreq.git
cd flashreq
npm install
node bin/flashreq.js --target 3000 --dir .
```

Add or improve route patterns in `src/scanner.js`, and update the README when adding frameworks or endpoint formats.

## Publishing to npm

Verify the package metadata and contents before publishing:

```bash
npm login
npm pack --dry-run
npm publish
```

For a release update:

```bash
npm version patch
npm publish
git push --follow-tags
```

Use `minor` or `major` according to the scope of the changes.

## License

[MIT](./LICENSE) - FlashReq is developed by [kraadev29](https://github.com/kraadev).
