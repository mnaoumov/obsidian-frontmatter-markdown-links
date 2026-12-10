/**
 * @file
 *
 * Records the README's hero film: a property holding two links, each drawn as a real link, a click on the
 * second one opening its note, and that note's Backlinks pane listing the note whose property links to it.
 *
 * It writes PNG frames and a manifest into `demo-films/multi-link-property/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are
 * ignored by git; the GIF, the MP4 and the poster are committed.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step
 * opens the source note in a fresh tab, closes every other tab and collapses the right sidebar, exactly as
 * the first step did. A tab keeps the notes it showed in its history, and its lit back arrow alone would
 * fail `encode-demo-films --loop=fail`.
 *
 * **The click is a trusted `clickElement`**, aimed at the link the plugin drew, so the film shows the
 * plugin's own link handling rather than a call to `openLinkText`.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by file to the
 * `capture-films:desktop` project in `scripts/vitest-config.ts`.
 */

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  pollInObsidian,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'multi-link-property';

const SOURCE_NOTE_PATH = 'Reading list.md';
const TARGET_NOTE_PATH = 'Chapter two.md';
const PROPERTY_KEY = 'chapters';
const TARGET_LINK_TEXT = 'Chapter two';

/**
 * The staged property holds SEVERAL links, because Obsidian draws a value that is one link as a link by
 * itself: a film of that would show nothing the plugin does.
 */
const SOURCE_NOTE_CONTENT = '---\n'
  + `${PROPERTY_KEY}: "[[Prologue]] and [Chapter two](<Chapter two.md>)"\n`
  + 'source: "[Obsidian Help](https://help.obsidian.md)"\n'
  + '---\n'
  + '# Reading list\n\n'
  + 'The links that matter here are the ones in the properties above.\n';

/**
 * A render settle: a poll can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 1200;

const WAIT_TIMEOUT_IN_MILLISECONDS = 60_000;

/**
 * Where the pointer rests between frames: the empty page below the note's text, which nothing highlights.
 */
const PARKED_POINTER_X = 600;
const PARKED_POINTER_Y = 550;

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    'Prologue.md': '# Prologue\n\nThe other note the property points at.\n',
    [SOURCE_NOTE_PATH]: SOURCE_NOTE_CONTENT,
    [TARGET_NOTE_PATH]: '# Chapter two\n\nThe note the property points at.\n'
  });
  await vault.syncToDevice();

  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await pollInObsidian({
    poll({ app }): boolean {
      return app.vault.getFileByPath('Prologue.md') !== null;
    },
    async start({ app, lib: { useVaultConfig } }): Promise<void> {
      // The properties panel is the subject, so it has to be in the document rather than in a side pane.
      // Set through the harness rather than `vault.setConfig`, so a late `vault.reloadConfig` cannot undo it.
      await useVaultConfig({ values: { propertiesInDocument: 'visible', showInlineTitle: false } });
      app.updateInlineTitleDisplay();
      app.workspace.leftSplit.collapse();
      await app.internalPlugins.getPluginById('backlink')?.enable();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the staged vault never became readable',
    until: (isPresent: boolean): boolean => isPresent,
    vaultPath: vaultPath()
  });
});

describe('desktop demo film', () => {
  it('multi-link-property - each link in one property opens its note and counts as a backlink', async () => {
    expect(await resetToSourceNote()).toEqual(['Prologue', TARGET_LINK_TEXT]);

    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    await film.shot(await shoot(), { caption: 'Several links in one property, each a real link', hold: 2 });

    await clickTargetLink();
    await film.shot(await shoot(), { caption: 'A click opens that link\'s own note', hold: 1.5 });

    expect(await openTargetBacklinks()).toContain('Reading list');
    await film.shot(await shoot(), { caption: 'And the property counts as a backlink', hold: 2 });

    expect(await resetToSourceNote()).toEqual(['Prologue', TARGET_LINK_TEXT]);
    await film.shot(await shoot(), { caption: 'Several links in one property, each a real link', hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(4);
  });
});

/**
 * Clicks the plugin's `Chapter two` link in the `chapters` property, with a trusted click, and waits until
 * that note is the active one.
 */
async function clickTargetLink(): Promise<void> {
  await evalInObsidian({
    async callback({ app, lib: { clickElement }, linkText, propertyKey }): Promise<void> {
      const linkEl = [...document.querySelectorAll<HTMLElement>(`.workspace-leaf.mod-active .metadata-property[data-property-key="${CSS.escape(propertyKey)}"] .metadata-link-inner`)]
        .find((el) => el.checkVisibility() && el.textContent === linkText);
      if (!linkEl) {
        throw new Error(`The ${linkText} link is not drawn in the ${propertyKey} property.`);
      }

      await clickElement({ element: linkEl });
      app.workspace.rightSplit.collapse();
    },
    input: { linkText: TARGET_LINK_TEXT, propertyKey: PROPERTY_KEY },
    vaultPath: vaultPath()
  });

  await pollInObsidian({
    poll({ app }): string {
      return app.workspace.getActiveFile()?.path ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the click never opened the linked note',
    until: (path: string): boolean => path === TARGET_NOTE_PATH,
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Clears the floating notices before a frame is taken: the plugin's suggestion notice waits for an answer,
 * and would sit over the subject of every frame.
 */
async function dismissNotices(): Promise<void> {
  await evalInObsidian({
    callback(): void {
      for (const noticeEl of document.querySelectorAll('.notice')) {
        noticeEl.detach();
      }
    },
    vaultPath: vaultPath()
  });
}

/**
 * Reveals the Backlinks pane of the active note in the right sidebar.
 *
 * @returns The text of the backlink entries.
 */
async function openTargetBacklinks(): Promise<string> {
  const backlinks = await pollInObsidian({
    poll(): string {
      return [...document.querySelectorAll('.backlink-pane .tree-item-inner')]
        .filter((el) => el.checkVisibility())
        .map((el) => el.textContent)
        .join(' ');
    },
    async start({ app }): Promise<void> {
      const [existingLeaf] = app.workspace.getLeavesOfType('backlink');
      if (existingLeaf) {
        await app.workspace.revealLeaf(existingLeaf);
      } else {
        app.commands.executeCommandById('backlink:open');
      }
      app.workspace.rightSplit.expand();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the Backlinks pane never listed the source note',
    until: (text: string): boolean => text.includes('Reading list'),
    vaultPath: vaultPath()
  });
  await settle();
  return backlinks;
}

/**
 * Opens the source note in a fresh tab in Reading view, closes every other tab, and collapses the right
 * sidebar, so the first and the last frame show the same state.
 *
 * @returns The texts of the visible links drawn in the `chapters` property.
 */
async function resetToSourceNote(): Promise<string[]> {
  await evalInObsidian({
    async callback({ app, lib: { moveMouse }, pointerX, pointerY, sourceNotePath }): Promise<void> {
      // The click leaves the pointer over the property row, whose hover outline would then differ between
      // the first frame and the last.
      await moveMouse({ x: pointerX, y: pointerY });

      const note = app.vault.getFileByPath(sourceNotePath);
      if (!note) {
        throw new Error('The staged note is missing.');
      }

      const previousLeaves = app.workspace.getLeavesOfType('markdown');
      const leaf = app.workspace.getLeaf('tab');
      await leaf.openFile(note, { active: true, state: { mode: 'preview' } });
      for (const previousLeaf of previousLeaves) {
        if (previousLeaf !== leaf) {
          previousLeaf.detach();
        }
      }
      app.workspace.setActiveLeaf(leaf, { focus: true });
      app.workspace.rightSplit.collapse();
    },
    input: { pointerX: PARKED_POINTER_X, pointerY: PARKED_POINTER_Y, sourceNotePath: SOURCE_NOTE_PATH },
    vaultPath: vaultPath()
  });

  const linkTexts = await pollInObsidian({
    input: { propertyKey: PROPERTY_KEY },
    poll({ propertyKey }): string[] {
      // With the plugin on, Obsidian's own single collapsed link stays in the row, hidden, beside the
      // plugin's two, so only the visible ones are the frame's subject.
      return [...document.querySelectorAll(`.workspace-leaf.mod-active .metadata-property[data-property-key="${CSS.escape(propertyKey)}"] .metadata-link-inner`)]
        .filter((el) => el.checkVisibility())
        .map((el) => el.textContent);
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the property never drew its two links',
    until: (texts: string[]): boolean => texts.length === 2,
    vaultPath: vaultPath()
  });
  await settle();
  return linkTexts;
}

async function settle(): Promise<void> {
  await evalInObsidian({
    async callback({ settleDelayInMilliseconds }): Promise<void> {
      await sleep(settleDelayInMilliseconds);
    },
    input: { settleDelayInMilliseconds: SETTLE_DELAY_IN_MILLISECONDS },
    vaultPath: vaultPath()
  });
}

async function shoot(): Promise<Uint8Array> {
  await dismissNotices();

  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

function vaultPath(): string {
  return getTemporaryVault().path;
}
