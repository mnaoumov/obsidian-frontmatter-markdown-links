import type { MarkdownView } from 'obsidian';

import dedent from 'dedent';
import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

/*
 * An external Markdown link whose address is in angle brackets, `[Text](<https://...>)`, showed the
 * address instead of the text, because the text widget patch handed Obsidian the bare address. The
 * patch also left that address in the widget, so Escape put it into the editor and the next commit
 * saved it over the whole link.
 */

const vault = getTemporaryVault();

const ALIAS = 'Time loop movies';
const URL = 'https://example.com/reel/38896605153319785';
const LINK = `[${ALIAS}](<${URL}>)`;
const EMBED = '![[external-link-alias-target]]';
const SCENARIO_TIMEOUT_IN_MS = 120_000;

beforeAll(() => {
  vault.populate({
    'external-link-alias-target.md': '# Target\n',
    'external-link-alias.base': dedent`
      views:
        - type: table
          name: Test
          order:
            - file.name
            - note.single
            - note.several\n
    `,
    'external-link-alias.md': `---
single: "${LINK}"
several:
  - "${LINK}"
embed: "${EMBED}"
---
# Source
`
  });
});

describe('an external link with angle brackets and a text', () => {
  it('should show its text in the Properties panel, for a single value and for a list', async () => {
    const result = await evalInObsidian({
      async callback({ app, lib: { waitUntil } }) {
        const file = app.vault.getFileByPath('external-link-alias.md');
        if (!file) {
          throw new Error('external-link-alias.md not found');
        }
        const leaf = app.workspace.getLeaf(true);
        await leaf.openFile(file);
        await app.workspace.revealLeaf(leaf);
        const view = leaf.view as MarkdownView;
        await view.setState({ mode: 'source', source: false }, { history: false });

        function findLink(key: string): HTMLElement | null {
          return view.containerEl.querySelector<HTMLElement>(`.metadata-property[data-property-key="${CSS.escape(key)}"] .external-link`);
        }

        await waitUntil({
          message: 'the property links did not render',
          predicate: () => findLink('single') !== null && findLink('several') !== null
        });

        const renderResult = {
          severalText: findLink('several')?.textContent,
          singleHref: findLink('single')?.dataset['href'],
          singleText: findLink('single')?.textContent
        };
        leaf.detach();
        return renderResult;
      },
      vaultPath: vault.path
    });

    expect(result).toEqual({ severalText: ALIAS, singleHref: URL, singleText: ALIAS });
  }, SCENARIO_TIMEOUT_IN_MS);

  it('should show its text in a Bases table, for a single value and for a list', async () => {
    const result = await evalInObsidian({
      async callback({ app, lib: { waitUntil } }) {
        const file = app.vault.getFileByPath('external-link-alias.base');
        if (!file) {
          throw new Error('external-link-alias.base not found');
        }
        const leaf = app.workspace.getLeaf(true);
        await leaf.openFile(file);
        await app.workspace.revealLeaf(leaf);

        function findLink(key: string): HTMLElement | null {
          return leaf.view.containerEl.querySelector<HTMLElement>(`.bases-td[data-property="note.${CSS.escape(key)}"] .external-link`);
        }

        await waitUntil({
          message: 'the Bases links did not render',
          predicate: () => findLink('single') !== null && findLink('several') !== null
        });

        const renderResult = {
          severalText: findLink('several')?.textContent,
          singleHref: findLink('single')?.dataset['href'],
          singleText: findLink('single')?.textContent
        };
        leaf.detach();
        return renderResult;
      },
      vaultPath: vault.path
    });

    expect(result).toEqual({ severalText: ALIAS, singleHref: URL, singleText: ALIAS });
  }, SCENARIO_TIMEOUT_IN_MS);

  it.each([
    { key: 'single', value: LINK },
    { key: 'embed', value: EMBED }
  ])('should keep the $key value as it was written after a canceled edit', async ({ key, value }) => {
    const result = await evalInObsidian({
      async callback({ app, key: propertyKey, lib: { pressKey, waitUntil } }) {
        const file = app.vault.getFileByPath('external-link-alias.md');
        if (!file) {
          throw new Error('external-link-alias.md not found');
        }
        const leaf = app.workspace.getLeaf(true);
        await leaf.openFile(file);
        await app.workspace.revealLeaf(leaf);
        const view = leaf.view as MarkdownView;
        await view.setState({ mode: 'source', source: false }, { history: false });
        const rowSelector = `.metadata-property[data-property-key="${CSS.escape(propertyKey)}"]`;

        async function startEditing(): Promise<HTMLElement> {
          await waitUntil({
            message: 'the edit button did not render',
            predicate: () => view.containerEl.querySelector(`${rowSelector} .metadata-link-flair`) !== null
          });
          view.containerEl.querySelector<HTMLElement>(`${rowSelector} .metadata-link-flair`)?.click();
          const inputEl = view.containerEl.querySelector<HTMLElement>(`${rowSelector} .metadata-input-longtext`);
          if (!inputEl) {
            throw new Error('The property editor did not open.');
          }
          return inputEl;
        }

        const firstInputEl = await startEditing();
        const firstText = firstInputEl.textContent;
        // The first Escape only closes the suggestion popup when one is open, so a second one may be needed.
        const MAX_ESCAPE_PRESSES = 2;
        for (let index = 0; index < MAX_ESCAPE_PRESSES && firstInputEl.isConnected; index++) {
          firstInputEl.focus();
          await pressKey({ key: 'Escape' });
        }

        const secondInputEl = await startEditing();
        const secondText = secondInputEl.textContent;

        leaf.detach();
        return { firstText, secondText };
      },
      input: { key },
      vaultPath: vault.path
    });

    // The editor text is exactly what Enter or leaving the field saves.
    expect(result).toEqual({ firstText: value, secondText: value });
  }, SCENARIO_TIMEOUT_IN_MS);
});
