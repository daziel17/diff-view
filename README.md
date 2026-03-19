# DiffView

Desktop app for comparing source code files and folders using Monaco Editor.

**Stack:** Tauri 2 · React 18 · TypeScript · Vite · Monaco Editor

---

## Requirements

- [Node.js](https://nodejs.org/) v18+
- [Rust](https://rustup.rs/) (install via `rustup`)
- Xcode Command Line Tools (macOS): `xcode-select --install`

---

## Running in development

```bash
# Install Node dependencies
npm install

# Start the app in development mode (compiles Rust + opens native window)
npx tauri dev
```

> The first run takes 2–5 minutes while Cargo downloads and compiles Rust dependencies. Subsequent runs start in seconds.

---

## Tests

```bash
npm test
```

---

## Production build

```bash
npx tauri build
```

The binary is output to `src-tauri/target/release/bundle/`.

---

## Available scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite dev server only (no native window) |
| `npx tauri dev` | Start the full app with native window |
| `npx tauri build` | Generate the production binary |
| `npm test` | Run unit tests with Vitest |
| `npm run test:watch` | Run tests in watch mode |
