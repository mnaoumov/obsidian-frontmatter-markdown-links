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
 * The plugin used to give Bases a numbered placeholder address for an external link with a text, and to
 * put the real link back into the first anchor drawn for it. A second cell with the same value, and every
 * formula that computes with the link, got the placeholder.
 *
 * The columns are narrow because a table draws only the columns that are in view.
 */

const vault = getTemporaryVault();

const PLUGIN_ID = 'frontmatter-markdown-links';
const SCENARIO_TIMEOUT_IN_MS = 120_000;

interface AnchorInfo {
  readonly href: string;
  readonly nestedLinkCount: number;
  readonly text: string;
}

beforeAll(() => {
  vault.populate({
    'external-link-1.md': `---
link: "[Example](https://example.com/page)"
links:
  - "[First](https://example.com/first)"
  - "[Second](https://example.com/second)"
linkWithUrlText: "[https://text.example.com](https://example.com/url-text)"
---
# Source 1
`,
    'external-link-2.md': `---
link: "[Example](https://example.com/page)"
---
# Source 2
`,
    'external-link.base': dedent`
      formulas:
        contains: note.link.contains("example.com/page")
        links: note.links
        linkWithUrlText: note.linkWithUrlText
        original: note.link
        sameValue: formula.original
        text: note.link + " x"
      filters:
        and:
          - file.name.startsWith("external-link-")
      views:
        - type: table
          name: Test
          groupBy:
            property: formula.original
            direction: ASC
          order:
            - formula.original
            - formula.sameValue
            - formula.links
            - formula.linkWithUrlText
            - formula.contains
            - formula.text
          columnSize:
            formula.original: 100
            formula.sameValue: 100
            formula.links: 100
            formula.linkWithUrlText: 100
            formula.contains: 100
            formula.text: 100\n
    `
  });
});

describe('an external link with a text in Bases', () => {
  it('should be the real link in every cell and in every formula', async () => {
    const result = await evalInObsidian({
      async callback({ app, lib: { waitUntil }, obsidianModule, PLUGIN_ID: pluginId }) {
        const TIMEOUT_IN_MILLISECONDS = 10_000;
        const file = app.vault.getFileByPath('external-link.base');
        if (!file) {
          throw new Error('external-link.base not found');
        }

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

        function getCells(name: string): HTMLElement[] {
          return [...leaf.view.containerEl.querySelectorAll<HTMLElement>(`.bases-td[data-property="formula.${CSS.escape(name)}"]`)];
        }

        function getAnchors(name: string): AnchorInfo[] {
          return getCells(name).flatMap((cellEl) =>
            [...cellEl.querySelectorAll('a')].map((aEl) => ({
              href: aEl.href,
              nestedLinkCount: aEl.querySelectorAll('.external-link, .internal-link').length,
              text: aEl.textContent
            }))
          );
        }

        await waitUntil({
          message: 'the cells did not render',
          predicate: () => getCells('text').filter((cellEl) => cellEl.textContent !== '').length > 1,
          timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS
        });

        const scenarioResult = {
          containsChecks: getCells('contains').map((cellEl) => cellEl.querySelector('input')?.checked),
          groupCount: leaf.view.containerEl.querySelectorAll('.bases-group-heading').length,
          links: getAnchors('links'),
          linkWithUrlText: getAnchors('linkWithUrlText'),
          original: getAnchors('original'),
          sameValue: getAnchors('sameValue'),
          texts: getCells('text').map((cellEl) => cellEl.textContent)
        };
        leaf.detach();
        return scenarioResult;
      },
      input: { PLUGIN_ID },
      vaultPath: vault.path
    });

    const exampleAnchor: AnchorInfo = { href: 'https://example.com/page', nestedLinkCount: 0, text: 'Example' };
    expect(result).toEqual({
      containsChecks: [true, true],
      groupCount: 1,
      links: [
        { href: 'https://example.com/first', nestedLinkCount: 0, text: 'First' },
        { href: 'https://example.com/second', nestedLinkCount: 0, text: 'Second' }
      ],
      linkWithUrlText: [{ href: 'https://example.com/url-text', nestedLinkCount: 0, text: 'https://text.example.com' }],
      original: [exampleAnchor, exampleAnchor],
      sameValue: [exampleAnchor, exampleAnchor],
      texts: ['https://example.com/page x', 'https://example.com/page x']
    });
  }, SCENARIO_TIMEOUT_IN_MS);
});
