# AGENTS.md

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## Cache persistence

The frontmatter cache uses `LocalDataStore`, scoped by `app.appId`, the manifest id and `frontmatter-links-v1`. Each `file:` record holds links and the processed mtime together. `legacy-import-v1` commits atomically with imported rows; the old IndexedDB stores remain intact. A malformed row rebuilds through the normal parser, and a failed import is retried on a later startup.

The cache owns debounced writes and connection disposal. Replacement and unload drain accepted writes before closing; initialization that completes after disposal closes its late connection. Failed writes remain queued until retry. Seed sharing is off by default, uses a versioned parser compatibility value and verifies local content before reuse. Any future setting that changes parsing must join that compatibility value.

## Desktop test setup

The desktop projects use `scripts/cache-integration-global-setup.ts` for startup and `scripts/cache-integration-after-layout-ready-global-setup.ts` for enabling the plugin after layout ready. Both install the toolkit's integration helper plugin and share `scripts/cache-integration-setup.ts` to register its library resolver. The restart regression needs the real `LocalDataStore` through the serialized callback's `lib` bag. `npm run test:integration:desktop` runs both timings. Other standard projects retain their shared setup.

## The documentation site is the demo vault

`https://mnaoumov.dev/obsidian-frontmatter-markdown-links/` is built from `demo-vault/` by `npm run docs:build` (`buildPluginDocsSite` from `@mnaoumov/obsidian-dev-toolkit/docs-site/plugin-docs-site`, configured in `scripts/docs-site-config.ts`), and deployed by `.github/workflows/build-pages.yml` on each release or a dispatch on `main`. A numbered vault-root note becomes `guides/<slug>/` with its number dropped (`02 Backlinks.md` is `guides/backlinks/`), `00 Start.md` is the home page, and other notes are pages under `vault/`. Renaming a numbered note therefore moves its URL, which the README links to. The generated pages under `docs/src/content/docs/` are gitignored.

**`.github/workflows/ci.yml` runs the gate, then `npm run docs:build`, on every push to `main` and every pull request**, so a documentation page that does not build fails there and not after a release. It calls the toolkit's `obsidian-plugin-ci.yml`.
