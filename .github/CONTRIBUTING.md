# Contributing

Thanks for your interest in MindBridge.

## Development

Install dependencies:

```bash
npm install
```

Start the web development server:

```bash
npm run dev
```

Start the Tauri desktop app in development mode:

```bash
npm run desktop:dev
```

## Checks

Before opening a pull request, run:

```bash
npm run lint
npm run test
npm run build
```

## Project structure

```text
src/          React, TypeScript, editor logic, file handling, and tests
src-tauri/    Tauri desktop shell, native permissions, icons, and Rust entrypoint
public/       Static web assets
docs/         Release notes and project documentation
```

## Pull requests

Please keep changes focused, include tests when changing behavior, and avoid committing generated outputs such as `dist/`, `node_modules/`, or `src-tauri/target/`.
