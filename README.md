# RAG Web

A lightweight RAG administration frontend built with Vue 3, TypeScript, Vite, Pinia, and Ant Design Vue.

## Development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3100` in a browser. In development, requests under `/api` are proxied to `http://localhost:8080`. Change the target in `.env.development` when needed.

Chat requests and the development API proxy use a 360-second timeout by default. Set `VITE_CHAT_TIMEOUT_MS` to a value greater than `330000` to use a longer timeout; restart Vite after changing it. A value at or below the backend's 330-second container deadline falls back to 360 seconds.

## Production build

```bash
pnpm build
pnpm preview
```

## Project structure

- `src/api`: Backend API definitions
- `src/router`: Route configuration
- `src/stores`: Pinia state stores
- `src/utils`: Shared utilities, including the HTTP client
- `src/views`: Application pages
