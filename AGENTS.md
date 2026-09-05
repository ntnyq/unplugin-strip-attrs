# Repository Guidelines

## Project Structure & Module Organization

`src/index.ts` creates the shared unplugin instance, while `src/types.ts` owns the public option types. Parsing and transformation logic belongs in `src/core/` (`transform.ts`, `tag.ts`, `value.ts`, and related helpers). Files such as `src/vite.ts`, `src/rollup.ts`, and `src/webpack.ts` are thin bundler-specific entry points. Tests live in `tests/`, grouped by syntax (`vue.test.ts`, `jsx.test.ts`, `html.test.ts`) or behavior (`options.test.ts`, `plugin.test.ts`). `dist/` is generated output; do not edit it directly.

## Build, Test, and Development Commands

Use Node.js LTS (the package requires Node 22.13+ or 24+) and pnpm 11.

- `pnpm install --frozen-lockfile` installs the exact dependency set.
- `pnpm dev` rebuilds source files in watch mode.
- `pnpm build` produces ESM bundles and declarations in `dist/`.
- `pnpm test` runs the Vitest suite once; use `pnpm vitest tests/vue.test.ts` for one file.
- `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` run the CI quality checks.
- `pnpm run release:check` runs linting, type checking, and tests in parallel.

## Coding Style & Naming Conventions

Write strict TypeScript and preserve the ESM-only API. `.editorconfig` and Oxfmt enforce two-space indentation, LF endings, single quotes, no semicolons, trailing commas, and an 80-column print width. Run `pnpm format` before submitting broad edits. Oxlint checks correctness, imports, JSDoc, TypeScript, promises, and style. Use camelCase for values/functions, PascalCase for types and exported plugin instances, and lowercase kebab-case for multiword files. Keep adapters thin and centralize shared behavior in `src/core/`.

## Testing Guidelines

Vitest is the test runner; test files use `*.test.ts` and `describe`/`it`. Add focused regression cases for every behavior change. Parser changes should cover relevant JSX, Vue, Svelte, HTML, Astro, or MDX edge cases, including comments, raw `script`/`style` content, bindings, and escaped values. There is no numeric coverage threshold, so prioritize representative failure cases and unchanged-input behavior.

## Commit & Pull Request Guidelines

Follow the repository’s Conventional Commit pattern: `feat: ...`, `fix(core): ...`, `docs: ...`, or `chore(ci): ...`. Keep commits narrowly scoped and use an imperative summary. Pull requests should explain the behavior and motivation, link related issues when applicable, list verification commands, and update tests plus `README.md` for public option or default changes. Screenshots are only needed for documentation changes with meaningful visual output.
