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
 * The plugin swaps the raw property for the time Bases reads it. It used to do that for a property the
 * note does not have too, and the swap back left the name on the note, so a formula over the whole
 * `note` listed a property that is not there.
 */

const vault = getTemporaryVault();

const PLUGIN_ID = 'frontmatter-markdown-links';
const SCENARIO_TIMEOUT_IN_MS = 120_000;

beforeAll(() => {
  vault.populate({
    'missing-property.base': dedent`
      formulas:
        keys: if(note.missing, "has missing; ", "no missing; ") + note.keys().join(",")
      filters:
        and:
          - file.name == "missing-property"
      views:
        - type: table
          name: Test
          order:
            - formula.keys\n
    `,
    'missing-property.md': `---
present: text
---
# Source
`
  });
});

describe('a Bases formula that reads a property the note does not have', () => {
  it('should not list that property among the keys of the note', async () => {
    const text = await evalInObsidian({
      async callback({ app, lib: { waitUntil }, obsidianModule, PLUGIN_ID: pluginId }) {
        const TIMEOUT_IN_MILLISECONDS = 10_000;
        const file = app.vault.getFileByPath('missing-property.base');
        if (!file) {
          throw new Error('missing-property.base not found');
        }

        // Without the plugin's patch the keys are right anyway, so the table opens only after the patch is there.
        await app.plugins.disablePlugin(pluginId);
        const valuePrototype = obsidianModule.ObjectValue.prototype;
        const nativeGet = Object.getOwnPropertyDescriptor(valuePrototype, 'get')?.value as unknown;
        await app.plugins.enablePlugin(pluginId);
        await waitUntil({
          message: 'the plugin did not patch the Bases values',
          predicate: () => Object.getOwnPropertyDescriptor(valuePrototype, 'get')?.value !== nativeGet,
          timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS
        });

        const leaf = app.workspace.getLeaf(true);
        await leaf.openFile(file);
        await app.workspace.revealLeaf(leaf);

        function findCell(): HTMLElement | null {
          return leaf.view.containerEl.querySelector<HTMLElement>('.bases-td[data-property="formula.keys"]');
        }

        await waitUntil({
          message: 'the cell did not render',
          predicate: () => Boolean(findCell()?.textContent),
          timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS
        });

        const cellText = findCell()?.textContent;
        leaf.detach();
        return cellText;
      },
      input: { PLUGIN_ID },
      vaultPath: vault.path
    });

    expect(text).toBe('no missing; present');
  }, SCENARIO_TIMEOUT_IN_MS);
});
