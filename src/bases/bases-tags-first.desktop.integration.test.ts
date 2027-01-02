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
 * The plugin used to find the classes of the Bases values from the first property that Bases read, by
 * putting probe values in it. Bases turns any value of `tags` into a list of tags, so when `tags` was
 * read first, the plugin patched that class in place of the text, URL and list ones, and the links in
 * the formula columns of every table stayed plain text.
 */

const vault = getTemporaryVault();

const PLUGIN_ID = 'frontmatter-markdown-links';
const SCENARIO_TIMEOUT_IN_MS = 120_000;

beforeAll(() => {
  vault.populate({
    'tags-first-target.md': '# Target\n',
    'tags-first.base': dedent`
      formulas:
        mixed: note.mixed
      filters:
        and:
          - file.name == "tags-first"
      views:
        - type: table
          name: Test
          order:
            - note.tags
            - formula.mixed\n
    `,
    'tags-first.md': `---
tags:
  - some-tag
mixed: "text [[tags-first-target]] and [Example](https://example.com)"
---
# Source
`
  });
});

describe('a Bases table that reads the tags of a note first', () => {
  it('should render the links in the text of the other columns', async () => {
    const result = await evalInObsidian({
      async callback({ app, lib: { waitUntil }, obsidianModule, PLUGIN_ID: pluginId }) {
        const TIMEOUT_IN_MILLISECONDS = 10_000;
        const file = app.vault.getFileByPath('tags-first.base');
        if (!file) {
          throw new Error('tags-first.base not found');
        }

        // Turning the plugin on again makes this table the first one it sees.
        await app.plugins.disablePlugin(pluginId);
        const valuePrototype = obsidianModule.ObjectValue.prototype;
        const nativeGet = Object.getOwnPropertyDescriptor(valuePrototype, 'get')?.value as unknown;
        await app.plugins.enablePlugin(pluginId);
        // The plugin patches Bases only after it has gone through the notes, and a table drawn before that keeps its plain text.
        await waitUntil({
          message: 'the plugin did not patch the Bases values',
          predicate: () => Object.getOwnPropertyDescriptor(valuePrototype, 'get')?.value !== nativeGet,
          timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS
        });

        const leaf = app.workspace.getLeaf(true);
        await leaf.openFile(file);
        await app.workspace.revealLeaf(leaf);

        function findCell(): HTMLElement | null {
          return leaf.view.containerEl.querySelector<HTMLElement>('.bases-td[data-property="formula.mixed"]');
        }

        await waitUntil({
          message: 'the cell did not render',
          predicate: () => Boolean(findCell()?.textContent),
          timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS
        });

        const internalLinkCount = findCell()?.querySelectorAll('.internal-link').length;
        const externalLinkCount = findCell()?.querySelectorAll('.external-link').length;
        leaf.detach();
        return { externalLinkCount, internalLinkCount };
      },
      input: { PLUGIN_ID },
      vaultPath: vault.path
    });

    expect(result).toEqual({ externalLinkCount: 1, internalLinkCount: 1 });
  }, SCENARIO_TIMEOUT_IN_MS);
});
