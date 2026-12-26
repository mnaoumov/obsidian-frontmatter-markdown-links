import type { AbortSignalComponent } from '@mnaoumov/obsidian-lib/components/abort-signal-component';
import type {
  PluginNoticeComponent,
  PluginNoticeComponentDelayedNotice
} from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { EditorExtensionRegistrar } from '@mnaoumov/obsidian-lib/editor-extension-registrar';
import type {
  App,
  CachedMetadata,
  Editor,
  FrontMatterCache,
  Notice as NoticeOriginal,
  TAbstractFile,
  TFile,
  WorkspaceLeaf
} from 'obsidian';

import { AbortSignalComponent as AbortSignalComponentCls } from '@mnaoumov/obsidian-lib/components/abort-signal-component';
import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { waitForAllAsyncOperations } from '@mnaoumov/typescript-test-toolkit/async-operation-tracking';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  App as AppCls,
  MarkdownView,
  TFile as TFileCls
} from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { LinkFixer } from './bases/link-fixer.ts';
import type { FrontmatterMarkdownLinksCache } from './metadata-cache/frontmatter-markdown-links-cache.ts';
import type { PatchedInputElementMap } from './properties/patched-input-element-map.ts';
import type { PluginSettingsComponent } from './settings/plugin-settings-component.ts';

import { PluginSettings } from './settings/plugin-settings.ts';

type AnyFunction = (...$arguments: never[]) => unknown;

interface BasesLocal {
  readonly note: BasesNotePrototype;
}

interface CacheGetKeysAccess {
  readonly getKeys: ReturnType<typeof vi.fn>;
}

interface CacheInitAccess {
  readonly init: ReturnType<typeof vi.fn>;
}

interface CacheRenameAccess {
  readonly rename: ReturnType<typeof vi.fn>;
}

interface ClearMetadataCacheAccess {
  readonly clearMetadataCache: AnyFunction;
}

interface ComponentModuleActual {
  readonly Component: new () => object;
}

interface HandleMetadataCacheChangedAccess {
  readonly handleMetadataCacheChanged: AnyFunction;
}

interface InternalPluginsLike {
  readonly getEnabledPluginById: AnyFunction;
}

interface LifecycleAugmentApp {
  readonly internalPlugins: InternalPluginsLike;
  readonly vault: VaultGetMarkdownFilesLike;
  readonly workspace: WorkspaceLeavesAndOnLike;
}

interface LinkDataShape {
  readonly isExternalUrl: boolean;
  readonly isWikilink: boolean;
  readonly url: string;
}

interface MockCacheInstanceAccess {
  readonly delete: ReturnType<typeof vi.fn>;
  readonly getFilePaths: ReturnType<typeof vi.fn>;
  readonly getTrackedFilePaths: ReturnType<typeof vi.fn>;
}

interface ProcessFrontmatterLinksInFileAccess {
  readonly processFrontmatterLinksInFile: AnyFunction;
}

interface ResolveLinksAccess {
  readonly resolveLinks: AnyFunction;
}

interface ValidCacheInstance {
  readonly deleteKey: ReturnType<typeof vi.fn>;
  readonly getLinks: ReturnType<typeof vi.fn>;
  readonly isCacheValid: ReturnType<typeof vi.fn>;
}

interface VaultGetMarkdownFilesLike {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test fixture reassigns this member during setup or scenario changes.
  getMarkdownFiles: AnyFunction;
}

interface WorkspaceLeavesAndOnLike {
  readonly getLeavesOfType: AnyFunction;
  readonly on: AnyFunction;
}

class BasesNotePrototype {
  public data: Record<string, unknown> = {};
  public get(key: string): unknown {
    return this.data[key];
  }
}

class MockBasesContext {
  public _local: BasesLocal;
  public constructor() {
    // The note's `get` lives on a real prototype so the BasesNoteGetPatchComponent (stubbed) can be
    // constructed with a real `getPrototypeOf(note)`.
    this._local = { note: new BasesNotePrototype() };
  }
}

// Stub the plugin's OWN sibling patch modules as no-op `Component` subclasses so the component's
// lifecycle loads them as children without driving real patch logic.
vi.mock('./properties/text-property-widget-render-patch-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  return { TextPropertyWidgetRenderPatchComponent: class extends Component {} };
});

vi.mock('./properties/abstract-input-suggest-get-value-patch-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  return { AbstractInputSuggestGetValuePatchComponent: class extends Component {} };
});

vi.mock('./properties/multitext-property-widget-render-patch-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  return { MultitextPropertyWidgetRenderPatchComponent: class extends Component {} };
});

vi.mock('./links/menu-show-at-mouse-event-patch-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  return { MenuShowAtMouseEventPatchComponent: class extends Component {} };
});

vi.mock('./metadata-cache/multi-link-property-update-patch-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  return { MultiLinkPropertyUpdatePatchComponent: class extends Component {} };
});

vi.mock('./bases/bases-note-get-patch-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  return { BasesNoteGetPatchComponent: class extends Component {} };
});

vi.mock('./editor/editor-get-clickable-token-at-patch-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  return { EditorGetClickableTokenAtPatchComponent: class extends Component {} };
});

// Stub the bases context constructor extraction (a runtime-coupled sibling module tested on its own).
// The component test drives the patching orchestration, so the resolved constructor is set per run.
// The rest of the module stays real, since `@mnaoumov/obsidian-lib` imports from it too.
vi.mock('@obsidian-typings/obsidian-public-latest/implementations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@obsidian-typings/obsidian-public-latest/implementations')>()),
  getBasesContextConstructor: vi.fn()
}));

vi.mock('./editor/frontmatter-links-editor-extension.ts', () => ({
  FrontMatterLinksViewPlugin: { createEditorExtension: vi.fn().mockReturnValue([]) }
}));

const { createMockCacheInstance, mockCacheConstructor } = vi.hoisted(() => {
  function buildMockCacheInstance(): object {
    return {
      add: vi.fn(),
      adoptSeeds: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(),
      deleteKey: vi.fn(),
      dispose: vi.fn().mockResolvedValue(undefined),
      getFilePaths: vi.fn().mockReturnValue([]),
      getKeys: vi.fn().mockReturnValue([]),
      getLinks: vi.fn().mockReturnValue([]),
      getTrackedFilePaths: vi.fn().mockReturnValue([]),
      init: vi.fn().mockResolvedValue(undefined),
      isCacheValid: vi.fn().mockReturnValue(false),
      publishSeeds: vi.fn().mockResolvedValue(undefined),
      rename: vi.fn(),
      updateFile: vi.fn()
    };
  }

  return {
    createMockCacheInstance: buildMockCacheInstance,
    mockCacheConstructor: vi.fn().mockImplementation(buildMockCacheInstance)
  };
});

vi.mock('./metadata-cache/frontmatter-markdown-links-cache.ts', () => ({
  FrontmatterMarkdownLinksCache: mockCacheConstructor
}));

// Stub the RETURN VALUE of specific obsidian-lib utility functions, spreading the real module so the
// other exports the real obsidian-lib components depend on remain intact.
vi.mock('@mnaoumov/obsidian-lib/metadata-cache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mnaoumov/obsidian-lib/metadata-cache')>();
  return {
    ...actual,
    getCacheSafe: vi.fn().mockResolvedValue(null)
  };
});

vi.mock('@mnaoumov/obsidian-lib/vault', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mnaoumov/obsidian-lib/vault')>();
  return {
    ...actual,
    getMarkdownFilesSorted: vi.fn().mockReturnValue([]),
    trashSafe: vi.fn().mockResolvedValue(true)
  };
});

vi.mock('@mnaoumov/obsidian-lib/loop', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mnaoumov/obsidian-lib/loop')>();
  return {
    ...actual,
    loop: vi.fn().mockResolvedValue(undefined)
  };
});

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { loop } from '@mnaoumov/obsidian-lib/loop';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { getCacheSafe } from '@mnaoumov/obsidian-lib/metadata-cache';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import {
  getMarkdownFilesSorted,
  trashSafe
} from '@mnaoumov/obsidian-lib/vault';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { getBasesContextConstructor } from '@obsidian-typings/obsidian-public-latest/implementations';

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { LinkFixer as LinkFixerCls } from './bases/link-fixer.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { FrontmatterMarkdownLinksComponent } from './frontmatter-markdown-links-component.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { PatchedInputElementMap as PatchedInputElementMapCls } from './properties/patched-input-element-map.ts';

interface ComponentAppAccess {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test fixture reassigns this member during setup or scenario changes.
  app: App;
}

interface CreateComponentOptions {
  readonly abortSignalComponent?: AbortSignalComponent;
  readonly app?: App;
  readonly shouldShowInitializationNotice?: boolean;
}

function createComponent(options: CreateComponentOptions = {}): FrontmatterMarkdownLinksComponent {
  const app = options.app ?? createMockApp();
  const abortSignalComponent = options.abortSignalComponent
    ?? castTo<AbortSignalComponent>(new AbortSignalComponentCls('frontmatter-markdown-links'));
  const editorExtensionRegistrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension: vi.fn() });
  const linkFixer = castTo<LinkFixer>(new LinkFixerCls());
  const patchedInputElementMap = castTo<PatchedInputElementMap>(new PatchedInputElementMapCls());
  const settings = new PluginSettings();
  if (options.shouldShowInitializationNotice !== undefined) {
    settings.shouldShowInitializationNotice = options.shouldShowInitializationNotice;
  }
  const pluginSettingsComponent = castTo<PluginSettingsComponent>({ settings });

  return new FrontmatterMarkdownLinksComponent({
    abortSignalComponent,
    app,
    editorExtensionRegistrar,
    linkFixer,
    patchedInputElementMap,
    pluginNoticeComponent: createMockPluginNoticeComponent(),
    pluginSettingsComponent
  });
}

function createMockApp(): App {
  const resolvedLinks: Record<string, Record<string, number>> = {};
  const unresolvedLinks: Record<string, Record<string, number>> = {};
  return castTo<App>({
    internalPlugins: {
      getEnabledPluginById: vi.fn().mockReturnValue(null)
    },
    metadataCache: {
      getCache: vi.fn().mockReturnValue(null),
      getFileByPath: vi.fn().mockReturnValue(null),
      // eslint-disable-next-line unicorn/name-replacements -- `getFirstLinkpathDest` is an Obsidian `MetadataCache` method name.
      getFirstLinkpathDest: vi.fn().mockReturnValue(null),
      on: vi.fn().mockReturnValue({}),
      resolvedLinks,
      resolveLinks: vi.fn(),
      trigger: vi.fn(),
      unresolvedLinks
    },
    vault: {
      getFileByPath: vi.fn().mockReturnValue(null),
      getMarkdownFiles: vi.fn().mockReturnValue([]),
      on: vi.fn().mockReturnValue({}),
      read: vi.fn().mockResolvedValue('')
    },
    workspace: {
      activeEditor: null,
      getActiveFile: vi.fn().mockReturnValue(null),
      getActiveViewOfType: vi.fn().mockReturnValue(null),
      getLeavesOfType: vi.fn().mockReturnValue([]),
      on: vi.fn().mockReturnValue({})
    }
  });
}

function createMockPluginNoticeComponent(): PluginNoticeComponent {
  return strictProxy<PluginNoticeComponent>({
    showNotice: castTo<PluginNoticeComponent['showNotice']>(vi.fn(() => strictProxy<NoticeOriginal>({ hide: vi.fn(), setMessage: vi.fn() }))),
    showNoticeAfterDelay: vi.fn(() => strictProxy<PluginNoticeComponentDelayedNotice>({ dispose: vi.fn() }))
  });
}

function getApp(component: FrontmatterMarkdownLinksComponent): App {
  return castTo<ComponentAppAccess>(component).app;
}

function makeTFile(path: string): TFile {
  const app = AppCls.createConfigured__();
  return castTo<TFile>(TFileCls.create__(app.vault, path));
}

function setApp(component: FrontmatterMarkdownLinksComponent, app: App): void {
  castTo<ComponentAppAccess>(component).app = app;
}

afterEach(() => {
  vi.clearAllMocks();
  mockCacheConstructor.mockImplementation(createMockCacheInstance);
  vi.mocked(getCacheSafe).mockReset().mockResolvedValue(null);
  vi.mocked(getMarkdownFilesSorted).mockReset().mockReturnValue([]);
  vi.mocked(trashSafe).mockReset().mockResolvedValue(true);
  vi.mocked(loop).mockReset().mockResolvedValue(undefined);
});

beforeEach(() => {
  vi.mocked(getBasesContextConstructor).mockReturnValue(castTo<ReturnType<typeof getBasesContextConstructor>>(MockBasesContext));
});

describe('FrontmatterMarkdownLinksComponent', () => {
  describe('onload lifecycle', () => {
    interface LifecycleApp {
      readonly app: App;
      readonly finishMetadataCacheIndexing: () => void;
      readonly metadataCacheOn: ReturnType<typeof vi.fn>;
      readonly registerEditorExtension: EditorExtensionRegistrar['registerEditorExtension'];
      readonly synchronize: ReturnType<typeof vi.fn>;
    }

    function createLifecycleApp(isMetadataCacheIndexing = false): LifecycleApp {
      let isCacheClean = !isMetadataCacheIndexing;
      const cleanCacheCallbacks: (() => void)[] = [];
      const metadataCacheOn = vi.fn().mockReturnValue({});
      const registerEditorExtension = vi.fn<EditorExtensionRegistrar['registerEditorExtension']>();
      const synchronize = vi.fn();

      const markdownLeafView = Object.create(MarkdownView.prototype) as object;
      Object.assign(markdownLeafView, {
        metadataEditor: { synchronize },
        rawFrontmatter: 'title: Hello'
      });
      const markdownLeaf = castTo<WorkspaceLeaf>({ view: markdownLeafView });

      const app = castTo<App>({
        internalPlugins: {
          getEnabledPluginById: vi.fn().mockReturnValue(null)
        },
        metadataCache: {
          getCache: vi.fn().mockReturnValue(null),
          initialized: true,
          isCacheClean: vi.fn(() => isCacheClean),
          on: metadataCacheOn,
          onCleanCache: vi.fn((callback: () => void) => {
            cleanCacheCallbacks.push(callback);
          }),
          resolvedLinks: {},
          resolveLinks: vi.fn(),
          trigger: vi.fn(),
          unresolvedLinks: {}
        },
        metadataTypeManager: {
          registeredTypeWidgets: {
            multitext: {},
            text: {}
          }
        },
        vault: {
          getFileByPath: vi.fn().mockReturnValue(null),
          // A realistic vault has at least one markdown file.
          // The real onMetadataCacheReady load path then reaches `patchBasesNote`'s normal branch.
          // (The temp-file `vault.create` fallback is covered in the `patchBasesNote` describe block.)
          getMarkdownFiles: vi.fn().mockReturnValue([makeTFile('existing.md')]),
          on: vi.fn().mockReturnValue({}),
          read: vi.fn().mockResolvedValue('')
        },
        workspace: {
          activeEditor: null,
          getActiveFile: vi.fn().mockReturnValue(null),
          getActiveViewOfType: vi.fn().mockReturnValue(null),
          getLeavesOfType: vi.fn((viewType: string) => {
            return viewType === 'markdown' ? [markdownLeaf] : [];
          }),
          iterateAllLeaves: vi.fn(),
          on: vi.fn().mockReturnValue({}),
          onLayoutReady: vi.fn((callback: () => void) => {
            callback();
          })
        }
      });

      function finishMetadataCacheIndexing(): void {
        isCacheClean = true;
        for (const callback of cleanCacheCallbacks.splice(0)) {
          callback();
        }
      }

      return { app, finishMetadataCacheIndexing, metadataCacheOn, registerEditorExtension, synchronize };
    }

    interface CreateLifecycleComponentOptions {
      readonly pluginNoticeComponent?: PluginNoticeComponent;
      readonly settings?: PluginSettings;
    }

    function createLifecycleComponent(app: App, registrar: EditorExtensionRegistrar, options: CreateLifecycleComponentOptions = {}): FrontmatterMarkdownLinksComponent {
      const abortSignalComponent = castTo<AbortSignalComponent>(new AbortSignalComponentCls('frontmatter-markdown-links'));
      const linkFixer = castTo<LinkFixer>(new LinkFixerCls());
      const patchedInputElementMap = castTo<PatchedInputElementMap>(new PatchedInputElementMapCls());
      const pluginSettingsComponent = castTo<PluginSettingsComponent>({ settings: options.settings ?? new PluginSettings() });

      return new FrontmatterMarkdownLinksComponent({
        abortSignalComponent,
        app,
        editorExtensionRegistrar: registrar,
        linkFixer,
        patchedInputElementMap,
        pluginNoticeComponent: options.pluginNoticeComponent ?? createMockPluginNoticeComponent(),
        pluginSettingsComponent
      });
    }

    it('cancels publication and drains the current cache when unloaded', async () => {
      vi.useFakeTimers();
      try {
        const { app, registerEditorExtension } = createLifecycleApp();
        const component = createLifecycleComponent(app, strictProxy<EditorExtensionRegistrar>({ registerEditorExtension }));
        component.load();
        await component['processAllNotes']();
        const cache = component['frontmatterMarkdownLinksCache'];
        component.unload();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(cache.dispose).toHaveBeenCalledOnce();
        expect(cache.publishSeeds).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('should register the editor extension and refresh markdown views on load', () => {
      const { app, registerEditorExtension, synchronize } = createLifecycleApp();
      const registrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension });
      const component = createLifecycleComponent(app, registrar);

      component.load();

      expect(registerEditorExtension).toHaveBeenCalled();
      // `refreshMarkdownViews` synchronizes the metadata editor twice for each markdown leaf.
      expect(synchronize).toHaveBeenCalledTimes(2);
      component.unload();
    });

    it('should clear the metadata cache and refresh views when unloaded', async () => {
      const { app, registerEditorExtension, synchronize } = createLifecycleApp();
      const registrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension });
      const component = createLifecycleComponent(app, registrar);
      // Spy before `load()`: the unload cleanup binds `clearMetadataCache` at load time.
      // The spy must therefore be in place before load for the registered cleanup to pick it up.
      const clearSpy = vi.spyOn(castTo<ClearMetadataCacheAccess>(component), 'clearMetadataCache')
        .mockResolvedValue(undefined);
      component.load();
      synchronize.mockClear();

      component.unload();

      // The unload-time cleanup fires `clearMetadataCache` fire-and-forget via the real `convertAsyncToSync`.
      await waitForAllAsyncOperations();
      expect(clearSpy).toHaveBeenCalled();
      // The registered cleanup runs `refreshMarkdownViews` again on unload.
      expect(synchronize).toHaveBeenCalled();
    });

    it('should run onMetadataCacheReady through the real load path and register cache listeners', async () => {
      vi.useFakeTimers();
      try {
        const { app, metadataCacheOn, registerEditorExtension } = createLifecycleApp();
        const registrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension });
        const component = createLifecycleComponent(app, registrar);

        component.load();
        // `LayoutReadyComponent.onload` schedules layout ready via `window.setTimeout(0)`, then the cache-ready step runs.
        await vi.runAllTimersAsync();

        // `onMetadataCacheReady` registers a metadataCache 'changed' listener.
        expect(metadataCacheOn).toHaveBeenCalledWith('changed', expect.any(Function));
        expect(vi.mocked(loop)).toHaveBeenCalled();
        component.unload();
      } finally {
        vi.useRealTimers();
      }
    });

    it('should start processing the notes only once the metadata cache has finished indexing', async () => {
      vi.useFakeTimers();
      try {
        const { app, finishMetadataCacheIndexing, metadataCacheOn, registerEditorExtension } = createLifecycleApp(true);
        const registrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension });
        const component = createLifecycleComponent(app, registrar);

        component.load();
        await vi.runAllTimersAsync();

        // Layout is ready, but Obsidian is still indexing, so the whole-vault pass must wait.
        expect(vi.mocked(loop)).not.toHaveBeenCalled();
        expect(metadataCacheOn).not.toHaveBeenCalled();

        finishMetadataCacheIndexing();
        await vi.runAllTimersAsync();

        expect(vi.mocked(loop)).toHaveBeenCalled();
        expect(metadataCacheOn).toHaveBeenCalledWith('changed', expect.any(Function));
        component.unload();
      } finally {
        vi.useRealTimers();
      }
    });

    it.each([
      { expectedNoticeCount: 1, shouldShowInitializationNotice: true },
      { expectedNoticeCount: 0, shouldShowInitializationNotice: false }
    ])('should start $expectedNoticeCount indexing notice(s) when shouldShowInitializationNotice is $shouldShowInitializationNotice', async ({ expectedNoticeCount, shouldShowInitializationNotice }) => {
      vi.useFakeTimers();
      try {
        const { app, finishMetadataCacheIndexing, registerEditorExtension } = createLifecycleApp(true);
        const pluginNoticeComponent = createMockPluginNoticeComponent();
        const settings = new PluginSettings();
        const component = createLifecycleComponent(app, strictProxy<EditorExtensionRegistrar>({ registerEditorExtension }), { pluginNoticeComponent, settings });
        // Changed after the constructor, as the stored settings are loaded only then.
        settings.shouldShowInitializationNotice = shouldShowInitializationNotice;

        component.load();
        await vi.runAllTimersAsync();

        expect(pluginNoticeComponent.showNoticeAfterDelay).toHaveBeenCalledTimes(expectedNoticeCount);
        // A wait left open would never let the async-operation tracking settle after the test.
        finishMetadataCacheIndexing();
        await vi.runAllTimersAsync();
        component.unload();
      } finally {
        vi.useRealTimers();
      }
    });

    it('should register no cache listener when unloaded while the notes are still being processed', async () => {
      vi.useFakeTimers();
      try {
        const { app, metadataCacheOn, registerEditorExtension } = createLifecycleApp();
        const registrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension });
        const component = createLifecycleComponent(app, registrar);
        vi.mocked(loop).mockImplementation(async () => {
          await noopAsync();
          component.unload();
        });

        component.load();
        await vi.runAllTimersAsync();

        expect(vi.mocked(loop)).toHaveBeenCalled();
        expect(metadataCacheOn).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('should route metadataCache changed events through the handleMetadataCacheChanged adapter', async () => {
      vi.useFakeTimers();
      try {
        const { app, metadataCacheOn, registerEditorExtension } = createLifecycleApp();
        const registrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension });
        const component = createLifecycleComponent(app, registrar);
        const handleSpy = vi.spyOn(castTo<HandleMetadataCacheChangedAccess>(component), 'handleMetadataCacheChanged')
          .mockResolvedValue(undefined);

        component.load();
        // `LayoutReadyComponent.onload` schedules layout ready via `window.setTimeout(0)`, then the cache-ready step runs.
        await vi.runAllTimersAsync();

        // `onMetadataCacheReady` registers exactly one metadataCache listener (the 'changed' adapter).
        const changedHandler = castTo<(file: TFile, data: string, cache: CachedMetadata) => void>(metadataCacheOn.mock.calls[0]?.[1]);
        const tfile = makeTFile('changed.md');
        const cache = castTo<CachedMetadata>({});

        // The adapter arrow unpacks the positional 'changed' event args into the params-object call.
        changedHandler(tfile, 'content', cache);

        expect(handleSpy).toHaveBeenCalledWith({ cache, data: 'content', file: tfile });
        component.unload();
      } finally {
        vi.useRealTimers();
      }
    });

    it('should patch the bases note during onMetadataCacheReady', async () => {
      vi.useFakeTimers();
      try {
        const { app, registerEditorExtension } = createLifecycleApp();
        const augmented = castTo<LifecycleAugmentApp>(app);
        augmented.vault.getMarkdownFiles = vi.fn().mockReturnValue([makeTFile('existing.md')]);
        const registrar = strictProxy<EditorExtensionRegistrar>({ registerEditorExtension });
        const component = createLifecycleComponent(app, registrar);

        component.load();
        await vi.runAllTimersAsync();
        await waitForAllAsyncOperations();

        expect(vi.mocked(getBasesContextConstructor)).toHaveBeenCalledWith(app);
        component.unload();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('handleDelete', () => {
    it('should delete the file path from the frontmatter cache', () => {
      const component = createComponent();
      const mockCache = castTo<MockCacheInstanceAccess>(component['frontmatterMarkdownLinksCache']);
      const file = strictProxy<TAbstractFile>({ path: 'some/file.md' });

      component['handleDelete'](file);

      expect(mockCache.delete).toHaveBeenCalledWith('some/file.md');
    });
  });

  describe('handleRename', () => {
    it('should call rename on the cache when the file is a TFile', () => {
      const component = createComponent();
      const mockCache = castTo<CacheRenameAccess & ValidCacheInstance>(component['frontmatterMarkdownLinksCache']);
      const file = makeTFile('new.md');

      component['handleRename'](file, 'old.md');

      expect(mockCache.rename).toHaveBeenCalledWith('old.md', file);
    });

    it('should not call rename when the file is not a TFile', () => {
      const component = createComponent();
      const mockCache = castTo<CacheRenameAccess>(component['frontmatterMarkdownLinksCache']);
      const file = strictProxy<TAbstractFile>({ path: 'some/folder' });

      component['handleRename'](file, 'other/folder');

      expect(mockCache.rename).not.toHaveBeenCalled();
    });
  });

  describe('handleFileOpen', () => {
    it('should not patch the editor when activeEditor is null', () => {
      const component = createComponent();

      component['handleFileOpen']();

      expect(component['isEditorPatched']).toBe(false);
    });

    it('should not patch the editor when activeEditor has no editor', () => {
      const component = createComponent();
      setApp(
        component,
        castTo<App>({
          workspace: {
            activeEditor: { editor: undefined }
          }
        })
      );

      component['handleFileOpen']();

      expect(component['isEditorPatched']).toBe(false);
    });

    it('should patch the editor when activeEditor has an editor', () => {
      const component = createComponent();
      const editorInstance = castTo<Editor>({});
      setApp(
        component,
        castTo<App>({
          workspace: {
            activeEditor: { editor: editorInstance }
          }
        })
      );

      component['handleFileOpen']();

      expect(component['isEditorPatched']).toBe(true);
    });

    it('should not re-patch when already patched', () => {
      const component = createComponent();
      component['isEditorPatched'] = true;
      const editorInstance = castTo<Editor>({});
      setApp(
        component,
        castTo<App>({
          workspace: {
            activeEditor: { editor: editorInstance }
          }
        })
      );
      const addChildSpy = vi.spyOn(component, 'addChild');

      component['handleFileOpen']();

      expect(addChildSpy).not.toHaveBeenCalled();
    });
  });

  describe('handleMetadataCacheChanged', () => {
    it('should process frontmatter links in the changed file asynchronously', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const cache = strictProxy<CachedMetadata>({ frontmatter: castTo<FrontMatterCache>({}) });
      const processSpy = vi.spyOn(castTo<ProcessFrontmatterLinksInFileAccess>(component), 'processFrontmatterLinksInFile')
        .mockResolvedValue(undefined);

      await component['handleMetadataCacheChanged']({ cache, data: 'content', file: tfile });

      // The handler fires `processFrontmatterLinksInFile` fire-and-forget via the real `invokeAsyncSafely`.
      await waitForAllAsyncOperations();
      expect(processSpy).toHaveBeenCalledWith({ cache, data: 'content', file: tfile });
    });
  });

  describe('processFrontmatterLinks', () => {
    it('should return false when there is no frontmatter', () => {
      const component = createComponent();
      const cache: CachedMetadata = {};

      const isResult = component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(isResult).toBe(false);
    });

    it('should return false for frontmatter with no links', () => {
      const component = createComponent();
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'plain text' }) };

      const isResult = component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(isResult).toBe(false);
    });

    it('should return false for an external-only link value', () => {
      const component = createComponent();
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'https://example.com' }) };

      const isResult = component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(isResult).toBe(false);
    });

    it('should not contribute single-value internal links (Obsidian caches those natively)', () => {
      const component = createComponent();
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ markdown: '[note](target.md)', wiki: '[[some/note]]' }) };

      const isResult = component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(isResult).toBe(false);
      expect(cache.frontmatterLinks ?? []).toHaveLength(0);
    });

    it('should return true and populate offset-based links for a multi-link string value', () => {
      const component = createComponent();
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'text [a](x.md) and [b](y.md)' }) };

      const isResult = component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(isResult).toBe(true);
      const links = cache.frontmatterLinks ?? [];
      expect(links).toHaveLength(2);
      expect(links.every((link) => 'startOffset' in link && 'endOffset' in link)).toBe(true);
      expect(links.map((link) => link.link).sort()).toEqual(['x.md', 'y.md']);
    });

    it('should process multi-link values nested in an object', () => {
      const component = createComponent();
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ outer: { inner: 'text [a](x.md) and [b](y.md)' } }) };

      const isResult = component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(isResult).toBe(true);
      expect((cache.frontmatterLinks ?? []).every((link) => link.key === 'outer.inner')).toBe(true);
    });

    it('should populate displayText from the alias', () => {
      const component = createComponent();
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'see [My Note](target.md) and [Other](other.md)' }) };

      component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(cache.frontmatterLinks?.[0]?.displayText).toBe('My Note');
    });

    it('should drop the previous contribution for a key before reprocessing', () => {
      const component = createComponent();
      const mockCache = castTo<CacheGetKeysAccess & ValidCacheInstance>(component['frontmatterMarkdownLinksCache']);
      mockCache.getKeys.mockReturnValue(['key']);
      const cache: CachedMetadata = {
        frontmatter: castTo<FrontMatterCache>({ key: 'text [a](x.md) and [b](y.md)' }),
        frontmatterLinks: [
          { displayText: 'stale', key: 'key', link: 'stale-target', original: 'stale' },
          { displayText: 'other', key: 'other', link: 'other-target', original: 'other' }
        ]
      };

      component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(mockCache.deleteKey).toHaveBeenCalledWith({ filePath: 'file.md', key: 'key' });
      const keyLinks = (cache.frontmatterLinks ?? []).filter((link) => link.key === 'key');
      expect(keyLinks.map((link) => link.link).sort()).toEqual(['x.md', 'y.md']);
      expect((cache.frontmatterLinks ?? []).map((link) => link.key)).toContain('other');
    });

    it('should recount the note\'s links after contributing', () => {
      const component = createComponent();
      const file = makeTFile('file.md');
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'text [a](x.md) and [b](y.md)' }) };

      component['processFrontmatterLinks']({ cache, file });

      expect(getApp(component).metadataCache.resolveLinks).toHaveBeenCalledWith('file.md');
      expect(getApp(component).metadataCache.trigger).toHaveBeenCalledWith('resolve', file);
    });

    it('should recount the note\'s links when its last contribution is gone', () => {
      const component = createComponent();
      const mockCache = castTo<CacheGetKeysAccess & ValidCacheInstance>(component['frontmatterMarkdownLinksCache']);
      mockCache.getKeys.mockReturnValue(['key']);
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'plain text' }) };

      const isResult = component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(isResult).toBe(false);
      expect(getApp(component).metadataCache.resolveLinks).toHaveBeenCalledWith('file.md');
    });

    it('should leave the counts to Obsidian for a note the plugin never contributed to', () => {
      const component = createComponent();
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'plain text' }) };

      component['processFrontmatterLinks']({ cache, file: makeTFile('file.md') });

      expect(getApp(component).metadataCache.resolveLinks).not.toHaveBeenCalled();
    });
  });

  describe('processFrontmatterLinksInFile', () => {
    it('should skip when already processing the same file', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'text [a](x.md) and [b](y.md)' }) };
      component['currentlyProcessingFiles'].add('file.md');

      await component['processFrontmatterLinksInFile']({ cache, file: tfile });

      expect(getApp(component).metadataCache.trigger).not.toHaveBeenCalled();
    });

    it('should skip when the frontmatter has no links', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'plain text' }) };

      await component['processFrontmatterLinksInFile']({ cache, file: tfile });

      expect(getApp(component).metadataCache.trigger).not.toHaveBeenCalled();
    });

    it('should trigger a metadataCache change when the frontmatter has links', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'text [a](x.md) and [b](y.md)' }) };

      await component['processFrontmatterLinksInFile']({ cache, data: 'content', file: tfile });

      expect(getApp(component).metadataCache.trigger).toHaveBeenCalledWith('changed', tfile, 'content', cache);
    });

    it('should read the file content when data is not provided', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'text [a](x.md) and [b](y.md)' }) };
      vi.mocked(getApp(component).vault.read).mockResolvedValue('file content');

      await component['processFrontmatterLinksInFile']({ cache, file: tfile });

      expect(getApp(component).vault.read).toHaveBeenCalledWith(tfile);
    });

    it('should clear the processing state after completion', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const cache: CachedMetadata = { frontmatter: castTo<FrontMatterCache>({ key: 'text [a](x.md) and [b](y.md)' }) };

      await component['processFrontmatterLinksInFile']({ cache, data: 'content', file: tfile });

      expect(component['currentlyProcessingFiles'].has('file.md')).toBe(false);
    });
  });

  describe('refreshMarkdownViews', () => {
    function createMarkdownLeaf(rawFrontmatter: string, synchronize: () => void): WorkspaceLeaf {
      const view = Object.create(MarkdownView.prototype) as object;
      Object.assign(view, {
        metadataEditor: { synchronize },
        rawFrontmatter
      });
      return castTo<WorkspaceLeaf>({ view });
    }

    it('should complete without error when there are no markdown leaves', () => {
      const component = createComponent();
      vi.mocked(getApp(component).workspace.getLeavesOfType).mockReturnValue([]);

      expect(() => {
        component['refreshMarkdownViews']();
      }).not.toThrow();
    });

    it('should skip leaves whose view is not a MarkdownView', () => {
      const component = createComponent();
      const synchronize = vi.fn();
      const nonMarkdownLeaf = castTo<WorkspaceLeaf>({ view: castTo<WorkspaceLeaf['view']>({}) });
      vi.mocked(getApp(component).workspace.getLeavesOfType).mockReturnValue([nonMarkdownLeaf]);

      component['refreshMarkdownViews']();

      expect(synchronize).not.toHaveBeenCalled();
    });

    it('should synchronize the metadata editor for markdown leaves', () => {
      const component = createComponent();
      const synchronize = vi.fn();
      const leaf = createMarkdownLeaf('title: Hello', synchronize);
      vi.mocked(getApp(component).workspace.getLeavesOfType).mockReturnValue([leaf]);

      component['refreshMarkdownViews']();

      expect(synchronize).toHaveBeenCalledTimes(2);
      expect(synchronize).toHaveBeenLastCalledWith({ title: 'Hello' });
    });

    it('should skip a leaf whose raw frontmatter is not valid YAML and still synchronize the others', () => {
      const component = createComponent();
      const invalidSynchronize = vi.fn();
      const validSynchronize = vi.fn();
      const invalidLeaf = createMarkdownLeaf('key: value: it is: invalid', invalidSynchronize);
      const validLeaf = createMarkdownLeaf('title: Hello', validSynchronize);
      vi.mocked(getApp(component).workspace.getLeavesOfType).mockReturnValue([invalidLeaf, validLeaf]);

      expect(() => {
        component['refreshMarkdownViews']();
      }).not.toThrow();

      expect(invalidSynchronize).not.toHaveBeenCalled();
      expect(validSynchronize).toHaveBeenLastCalledWith({ title: 'Hello' });
    });
  });

  describe('handleMouseDown', () => {
    function createLinkTarget(linkData: LinkDataShape): HTMLElement {
      const target = createDiv();
      target.dataset['frontmatterMarkdownLinksLinkData'] = JSON.stringify(linkData);
      activeDocument.body.append(target);
      return target;
    }

    it('should do nothing for a right-button click', () => {
      const component = createComponent();
      const RIGHT_BUTTON = 2;
      const $event = castTo<MouseEvent>({
        button: RIGHT_BUTTON,
        preventDefault: vi.fn(),
        stopImmediatePropagation: vi.fn()
      });

      component['handleMouseDown']($event);

      expect($event.preventDefault).not.toHaveBeenCalled();
    });

    it('should do nothing when the target has no link data', () => {
      const component = createComponent();
      const target = createDiv();
      const $event = castTo<MouseEvent>({
        button: 0,
        preventDefault: vi.fn(),
        stopImmediatePropagation: vi.fn(),
        target
      });

      component['handleMouseDown']($event);

      expect($event.preventDefault).not.toHaveBeenCalled();
    });

    it('should do nothing when the event has no target', () => {
      const component = createComponent();
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveViewOfType: vi.fn().mockReturnValue(null)
          }
        })
      );
      const $event = castTo<MouseEvent>({ button: 0, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), target: null });

      component['handleMouseDown']($event);

      expect($event.preventDefault).not.toHaveBeenCalled();
    });

    it('should do nothing in source mode without a mod key', () => {
      const component = createComponent();
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveViewOfType: vi.fn().mockReturnValue(createSourceModeView())
          }
        })
      );
      const target = createLinkTarget({ isExternalUrl: false, isWikilink: false, url: 'note.md' });
      const $event = castTo<MouseEvent>({ button: 0, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), target });

      component['handleMouseDown']($event);

      expect($event.preventDefault).not.toHaveBeenCalled();
      target.remove();
    });

    it('should open an external URL in a new tab on middle-click', () => {
      const component = createComponent();
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveViewOfType: vi.fn().mockReturnValue(null)
          }
        })
      );
      const openSpy = vi.spyOn(activeWindow, 'open').mockReturnValue(null);
      const target = createLinkTarget({ isExternalUrl: true, isWikilink: false, url: 'https://example.com' });
      const $event = castTo<MouseEvent>({ button: 1, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), target });

      component['handleMouseDown']($event);

      expect(openSpy).toHaveBeenCalledWith('https://example.com', 'tab');
      // The capturing click handler blocks the follow-up click.
      const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      const clickPreventSpy = vi.spyOn(clickEvent, 'preventDefault');
      target.dispatchEvent(clickEvent);
      expect(clickPreventSpy).toHaveBeenCalled();
      openSpy.mockRestore();
      target.remove();
    });

    it('should block the follow-up auxclick after a middle-click so the note does not open twice', () => {
      const component = createComponent();
      const openLinkText = vi.fn().mockResolvedValue(undefined);
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveFile: vi.fn().mockReturnValue(makeTFile('current.md')),
            getActiveViewOfType: vi.fn().mockReturnValue(null),
            openLinkText
          }
        })
      );
      const MIDDLE_BUTTON = 1;
      const target = createLinkTarget({ isExternalUrl: false, isWikilink: false, url: 'note.md' });
      const $event = castTo<MouseEvent>({ button: MIDDLE_BUTTON, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), target });

      component['handleMouseDown']($event);

      // Browsers fire `auxclick` (not `click`) for the middle button. Obsidian's native handler opens
      // the link on this event, so the plugin must swallow it to avoid opening the note a second time.
      const auxclickEvent = new MouseEvent('auxclick', { bubbles: true, button: MIDDLE_BUTTON, cancelable: true });
      const auxclickPreventSpy = vi.spyOn(auxclickEvent, 'preventDefault');
      const auxclickStopSpy = vi.spyOn(auxclickEvent, 'stopImmediatePropagation');
      target.dispatchEvent(auxclickEvent);

      expect(auxclickPreventSpy).toHaveBeenCalled();
      expect(auxclickStopSpy).toHaveBeenCalled();
      target.remove();
    });

    it('should open an external URL in the same tab on left-click', () => {
      const component = createComponent();
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveViewOfType: vi.fn().mockReturnValue(null)
          }
        })
      );
      const openSpy = vi.spyOn(activeWindow, 'open').mockReturnValue(null);
      const target = createLinkTarget({ isExternalUrl: true, isWikilink: false, url: 'https://example.com' });
      const $event = castTo<MouseEvent>({ button: 0, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), target });

      component['handleMouseDown']($event);

      expect(openSpy).toHaveBeenCalledWith('https://example.com', '');
      openSpy.mockRestore();
      target.remove();
    });

    it('should do nothing for an internal link when there is no active file', () => {
      const component = createComponent();
      const getActiveFile = vi.fn().mockReturnValue(null);
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveFile,
            getActiveViewOfType: vi.fn().mockReturnValue(null)
          }
        })
      );
      const target = createLinkTarget({ isExternalUrl: false, isWikilink: false, url: 'note.md' });
      const $event = castTo<MouseEvent>({ button: 0, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), target });

      component['handleMouseDown']($event);

      expect($event.preventDefault).toHaveBeenCalled();
      expect(getActiveFile).toHaveBeenCalled();
      target.remove();
    });

    it('should open the link text for an internal link with an active file', async () => {
      const component = createComponent();
      const openLinkText = vi.fn().mockResolvedValue(undefined);
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveFile: vi.fn().mockReturnValue(makeTFile('current.md')),
            getActiveViewOfType: vi.fn().mockReturnValue(null),
            openLinkText
          }
        })
      );
      const target = createLinkTarget({ isExternalUrl: false, isWikilink: false, url: 'note.md' });
      const $event = castTo<MouseEvent>({ button: 0, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), target });

      component['handleMouseDown']($event);
      // The handler opens the link fire-and-forget via the real `invokeAsyncSafely`.
      await waitForAllAsyncOperations();

      expect(openLinkText).toHaveBeenCalledWith('note.md', 'current.md', false);
      target.remove();
    });
  });

  describe('handleMouseOver', () => {
    it('should do nothing when the target has no link data', () => {
      const component = createComponent();
      const target = createDiv();
      const $event = castTo<MouseEvent>({
        preventDefault: vi.fn(),
        target
      });

      component['handleMouseOver']($event);

      expect($event.preventDefault).not.toHaveBeenCalled();
    });

    it('should not trigger hover for external URL links', () => {
      const component = createComponent();
      const trigger = vi.fn();
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveViewOfType: vi.fn().mockReturnValue(null),
            trigger
          }
        })
      );
      const target = createDiv();
      target.dataset['frontmatterMarkdownLinksLinkData'] = JSON.stringify({ isExternalUrl: true, isWikilink: false, url: 'https://example.com' });
      activeDocument.body.append(target);
      const $event = castTo<MouseEvent>({ preventDefault: vi.fn(), target });

      component['handleMouseOver']($event);

      expect($event.preventDefault).not.toHaveBeenCalled();
      expect(trigger).not.toHaveBeenCalled();
      target.remove();
    });

    it('should trigger a hover-link event for internal links', () => {
      const component = createComponent();
      const trigger = vi.fn();
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveViewOfType: vi.fn().mockReturnValue(null),
            trigger
          }
        })
      );
      const target = createDiv();
      target.dataset['frontmatterMarkdownLinksLinkData'] = JSON.stringify({ isExternalUrl: false, isWikilink: false, url: 'target/note.md' });
      activeDocument.body.append(target);
      const $event = castTo<MouseEvent>({ preventDefault: vi.fn(), target });

      component['handleMouseOver']($event);

      expect($event.preventDefault).toHaveBeenCalled();
      expect(trigger).toHaveBeenCalledWith('hover-link', expect.objectContaining({ linktext: 'target/note.md', source: 'source' }));
      target.remove();
    });

    it('should use the markdown view hover source when triggering hover-link', () => {
      const component = createComponent();
      const trigger = vi.fn();
      const markdownView = castTo<MarkdownView>({
        getHoverSource: vi.fn().mockReturnValue('preview')
      });
      setApp(
        component,
        strictProxy<App>({
          workspace: {
            getActiveViewOfType: vi.fn().mockReturnValue(markdownView),
            trigger
          }
        })
      );
      const target = createDiv();
      target.dataset['frontmatterMarkdownLinksLinkData'] = JSON.stringify({ isExternalUrl: false, isWikilink: false, url: 'note.md' });
      activeDocument.body.append(target);
      const $event = castTo<MouseEvent>({ preventDefault: vi.fn(), target });

      component['handleMouseOver']($event);

      expect(trigger).toHaveBeenCalledWith('hover-link', expect.objectContaining({ source: 'preview' }));
      target.remove();
    });
  });

  describe('clearMetadataCache', () => {
    it('should skip a file whose cache has no frontmatterLinks', async () => {
      const component = createComponent();
      vi.mocked(castTo<MockCacheInstanceAccess>(component['frontmatterMarkdownLinksCache']).getFilePaths).mockReturnValue(['file.md']);
      vi.mocked(getApp(component).metadataCache.getCache).mockReturnValue({});

      await component['clearMetadataCache']();

      expect(getApp(component).metadataCache.trigger).not.toHaveBeenCalled();
    });

    it('should skip triggering a change when the vault file is not found', async () => {
      const component = createComponent();
      const mockCache = castTo<CacheGetKeysAccess & MockCacheInstanceAccess>(component['frontmatterMarkdownLinksCache']);
      mockCache.getFilePaths.mockReturnValue(['missing.md']);
      mockCache.getKeys.mockReturnValue(['key1']);
      vi.mocked(getApp(component).metadataCache.getCache).mockReturnValue({
        frontmatterLinks: [{ displayText: 'link', key: 'key1', link: 'target', original: 'orig' }]
      });
      vi.mocked(getApp(component).vault.getFileByPath).mockReturnValue(null);

      await component['clearMetadataCache']();

      expect(getApp(component).metadataCache.trigger).not.toHaveBeenCalled();
    });

    it('should trigger a cache change for a file with frontmatter links and a valid vault file', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const mockCache = castTo<CacheGetKeysAccess & MockCacheInstanceAccess>(component['frontmatterMarkdownLinksCache']);
      mockCache.getFilePaths.mockReturnValue(['file.md']);
      mockCache.getKeys.mockReturnValue(['key1']);
      vi.mocked(getApp(component).metadataCache.getCache).mockReturnValue({
        frontmatterLinks: [{ displayText: 'link', key: 'key1', link: 'target', original: 'orig' }]
      });
      vi.mocked(getApp(component).vault.getFileByPath).mockReturnValue(tfile);
      vi.mocked(getApp(component).vault.read).mockResolvedValue('file content');

      await component['clearMetadataCache']();

      expect(getApp(component).metadataCache.trigger).toHaveBeenCalledWith('changed', tfile, 'file content', expect.any(Object));
      expect(getApp(component).metadataCache.resolveLinks).toHaveBeenCalledWith('file.md');
      expect(getApp(component).metadataCache.trigger).toHaveBeenCalledWith('resolve', tfile);
    });

    it('should keep remaining frontmatter links when not all keys match', async () => {
      const component = createComponent();
      const tfile = makeTFile('file.md');
      const mockCache = castTo<CacheGetKeysAccess & MockCacheInstanceAccess>(component['frontmatterMarkdownLinksCache']);
      mockCache.getFilePaths.mockReturnValue(['file.md']);
      mockCache.getKeys.mockReturnValue(['key1']);
      const remainingLink = { displayText: 'keep', key: 'key2', link: 'keep-target', original: 'keep' };
      const cacheToClear: CachedMetadata = {
        frontmatterLinks: [
          { displayText: 'drop', key: 'key1', link: 'target', original: 'orig' },
          remainingLink
        ]
      };
      vi.mocked(getApp(component).metadataCache.getCache).mockReturnValue(cacheToClear);
      vi.mocked(getApp(component).vault.getFileByPath).mockReturnValue(tfile);
      vi.mocked(getApp(component).vault.read).mockResolvedValue('content');

      await component['clearMetadataCache']();

      expect(cacheToClear.frontmatterLinks).toEqual([remainingLink]);
    });
  });

  describe('resolveLinks', () => {
    it('should rebuild the note\'s link counts through Obsidian and announce them', () => {
      const component = createComponent();
      const tfile = makeTFile('note.md');

      component['resolveLinks'](tfile);

      expect(getApp(component).metadataCache.resolveLinks).toHaveBeenCalledWith('note.md');
      expect(getApp(component).metadataCache.trigger).toHaveBeenCalledWith('resolve', tfile);
    });
  });

  describe('processAllNotes', () => {
    it('should reinitialize the cache and call loop', async () => {
      const component = createComponent();

      await component['processAllNotes']();

      expect(vi.mocked(castTo<CacheInitAccess>(component['frontmatterMarkdownLinksCache']).init)).toHaveBeenCalledWith(getApp(component));
      expect(vi.mocked(loop)).toHaveBeenCalled();
    });

    it('should delete cached file paths that are no longer in the vault', async () => {
      vi.mocked(loop).mockImplementation(async () => {
        await noopAsync();
      });
      const component = createComponent();
      const nextInstance = castTo<MockCacheInstanceAccess>(createMockCacheInstance());
      nextInstance.getTrackedFilePaths.mockReturnValue(['old-file.md']);
      mockCacheConstructor.mockImplementationOnce(function mockNextCacheInstance(this: Record<string, unknown>) {
        Object.assign(this, nextInstance);
        return this;
      });

      await component['processAllNotes']();

      expect(nextInstance.delete).toHaveBeenCalledWith('old-file.md');
    });

    it('should sweep mtime-only paths, which getFilePaths does not report', async () => {
      vi.mocked(loop).mockImplementation(async () => {
        await noopAsync();
      });
      const component = createComponent();
      const nextInstance = castTo<MockCacheInstanceAccess>(createMockCacheInstance());
      // A note processed with no frontmatter links holds an mtime row and no links row.
      nextInstance.getFilePaths.mockReturnValue([]);
      nextInstance.getTrackedFilePaths.mockReturnValue(['mtime-only.md']);
      mockCacheConstructor.mockImplementationOnce(function mockNextCacheInstance(this: Record<string, unknown>) {
        Object.assign(this, nextInstance);
        return this;
      });

      await component['processAllNotes']();

      expect(nextInstance.delete).toHaveBeenCalledWith('mtime-only.md');
    });

    it('should not sweep when the loop was cut short by the abort signal', async () => {
      vi.mocked(loop).mockImplementation(async () => {
        await noopAsync();
      });
      const component = createComponent({ abortSignalComponent: castTo<AbortSignalComponent>({ abortSignal: AbortSignal.abort() }) });
      const nextInstance = castTo<MockCacheInstanceAccess>(createMockCacheInstance());
      nextInstance.getTrackedFilePaths.mockReturnValue(['unvisited.md']);
      mockCacheConstructor.mockImplementationOnce(function mockNextCacheInstance(this: Record<string, unknown>) {
        Object.assign(this, nextInstance);
        return this;
      });

      await component['processAllNotes']();

      // `loop` returns rather than throws on abort, so the unvisited paths are still in the set - they
      // are notes the loop never reached, not notes missing from the vault.
      expect(nextInstance.delete).not.toHaveBeenCalled();
    });

    it('should pass shouldShowInitializationNotice from settings to loop', async () => {
      const component = createComponent({ shouldShowInitializationNotice: false });

      await component['processAllNotes']();

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      expect(loopParams?.shouldShowProgressBar).toBe(false);
    });

    it('should pass a buildNoticeMessage that formats the note path', async () => {
      const component = createComponent();

      await component['processAllNotes']();

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      const note = makeTFile('some/note.md');
      const message = loopParams?.buildNoticeMessage({ item: note, iterationString: '1/10' });
      expect(message).toContain('some/note.md');
    });

    it('should iterate the markdown files returned by getMarkdownFilesSorted', async () => {
      const component = createComponent();
      vi.mocked(getMarkdownFilesSorted).mockReturnValue([makeTFile('a.md')]);

      await component['processAllNotes']();

      const loopParams = vi.mocked(loop).mock.calls.at(-1)?.[0];
      expect(loopParams?.items).toHaveLength(1);
    });
  });

  describe('processAllNotes processItem', () => {
    type ProcessItemFunction = (note: TFile) => Promise<void>;

    interface CaptureProcessItemResult {
      readonly cacheInstance: MockCacheInstanceAccess & ValidCacheInstance;
      readonly processItem: ProcessItemFunction;
    }

    async function captureProcessItem(component: FrontmatterMarkdownLinksComponent): Promise<CaptureProcessItemResult> {
      const nextInstance = castTo<CaptureProcessItemResult['cacheInstance']>(createMockCacheInstance());
      mockCacheConstructor.mockImplementationOnce(function mockNextCacheInstance(this: Record<string, unknown>) {
        Object.assign(this, nextInstance);
        return this;
      });
      await component['processAllNotes']();
      const loopParams = vi.mocked(loop).mock.calls.at(-1)?.[0];
      return {
        cacheInstance: nextInstance,
        processItem: castTo<ProcessItemFunction>(loopParams?.processItem)
      };
    }

    // The live cache Obsidian holds and the copy `getCacheSafe` returns hold the same arrays, as in Obsidian.
    function mockNoteCache(component: FrontmatterMarkdownLinksComponent, cache: Awaited<ReturnType<typeof getCacheSafe>>): void {
      vi.mocked(getCacheSafe).mockResolvedValue(cache);
      vi.mocked(getApp(component).metadataCache.getCache).mockReturnValue(cache);
    }

    it('should process invalid-cache notes via processFrontmatterLinksInFile', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const processSpy = vi.spyOn(castTo<ProcessFrontmatterLinksInFileAccess>(component), 'processFrontmatterLinksInFile')
        .mockResolvedValue(undefined);
      mockNoteCache(component, { features: [] });
      const { processItem } = await captureProcessItem(component);

      await processItem(note);

      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- expect.any(...) is an asymmetric matcher typed `any`.
      expect(processSpy).toHaveBeenCalledWith({ cache: expect.any(Object), file: note });
    });

    it('should return early for invalid-cache notes when no cache is available', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const processSpy = vi.spyOn(castTo<ProcessFrontmatterLinksInFileAccess>(component), 'processFrontmatterLinksInFile')
        .mockResolvedValue(undefined);
      mockNoteCache(component, null);
      const { processItem } = await captureProcessItem(component);

      await processItem(note);

      expect(processSpy).not.toHaveBeenCalled();
    });

    it('should return early for valid-cache notes with no cached links', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      cacheInstance.getLinks.mockReturnValue([]);
      vi.mocked(getCacheSafe).mockClear();

      await processItem(note);

      expect(vi.mocked(getCacheSafe)).not.toHaveBeenCalled();
    });

    it('should return early for valid-cache notes when getCacheSafe returns null', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      cacheInstance.getLinks.mockReturnValue([{ displayText: 'd', key: 'key', link: 'target.md', original: 'orig' }]);
      mockNoteCache(component, null);
      const resolveSpy = vi.spyOn(castTo<ResolveLinksAccess>(component), 'resolveLinks');

      await processItem(note);

      expect(resolveSpy).not.toHaveBeenCalled();
    });

    it('should restore obsidian links and delete keys whose value changed', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      cacheInstance.getLinks.mockReturnValue([{ displayText: 'd', endOffset: 9, key: 'key', link: 'target.md', original: 'expected-original', startOffset: 0 }]);
      const obsidianLink = { displayText: 'obs', key: 'key', link: 'obs-target.md', original: 'obs' };
      mockNoteCache(component, {
        features: [],
        frontmatter: castTo<FrontMatterCache>({ key: 'different-value' }),
        frontmatterLinks: [obsidianLink]
      });

      await processItem(note);

      expect(cacheInstance.deleteKey).toHaveBeenCalledWith({ filePath: 'note.md', key: 'key' });
    });

    it('should keep matching links and recount the note\'s links', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      cacheInstance.getLinks.mockReturnValue([{ displayText: 'd', endOffset: 9, key: 'key', link: 'target.md', original: 'expected-original', startOffset: 0 }]);
      mockNoteCache(component, {
        features: [],
        frontmatter: castTo<FrontMatterCache>({ key: 'expected-original' }),
        frontmatterLinks: []
      });
      const resolveSpy = vi.spyOn(castTo<ResolveLinksAccess>(component), 'resolveLinks');

      await processItem(note);

      expect(resolveSpy).toHaveBeenCalledWith(note);
    });

    it('should drop a legacy offset-less cached link and restore the obsidian entry', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      // A single-value entry persisted by a version predating Obsidian's native caching: no offsets,
      // value unchanged. It must be dropped (not restored) even though its value still matches.
      cacheInstance.getLinks.mockReturnValue([{ displayText: 'd', key: 'key', link: 'target.md', original: 'expected-original' }]);
      const obsidianLink = { displayText: 'obs', key: 'key', link: 'target.md', original: 'expected-original' };
      const frontmatterLinks = [obsidianLink];
      mockNoteCache(component, {
        features: [],
        frontmatter: castTo<FrontMatterCache>({ key: 'expected-original' }),
        frontmatterLinks
      });
      const resolveSpy = vi.spyOn(castTo<ResolveLinksAccess>(component), 'resolveLinks');

      await processItem(note);

      expect(cacheInstance.deleteKey).toHaveBeenCalledWith({ filePath: 'note.md', key: 'key' });
      // The counts are rebuilt from the restored entry, so the legacy link is not counted on top of it.
      expect(resolveSpy).toHaveBeenCalledWith(note);
      // Obsidian's own entry for the key is restored so the single link is not lost.
      expect(frontmatterLinks).toContain(obsidianLink);
    });

    it('should not restore an obsidian link when none exists for a changed key', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      cacheInstance.getLinks.mockReturnValue([{ displayText: 'd', endOffset: 9, key: 'key', link: 'target.md', original: 'expected-original', startOffset: 0 }]);
      mockNoteCache(component, {
        features: [],
        frontmatter: castTo<FrontMatterCache>({ key: 'changed-value' }),
        frontmatterLinks: []
      });

      await processItem(note);

      expect(cacheInstance.deleteKey).toHaveBeenCalledWith({ filePath: 'note.md', key: 'key' });
    });

    it('should add the cached links to the cache Obsidian holds, not to the copy getCacheSafe returns', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      const link = { displayText: 'd', endOffset: 9, key: 'key', link: 'target.md', original: 'expected-original', startOffset: 0 };
      cacheInstance.getLinks.mockReturnValue([link]);
      // The plugin took its links back on unload, so neither object has a `frontmatterLinks` array.
      const frontmatter = castTo<FrontMatterCache>({ key: 'expected-original' });
      const liveCache: CachedMetadata = { frontmatter };
      vi.mocked(getCacheSafe).mockResolvedValue({ features: [], frontmatter });
      vi.mocked(getApp(component).metadataCache.getCache).mockReturnValue(liveCache);

      await processItem(note);

      expect(liveCache.frontmatterLinks).toEqual([link]);
    });

    it('should default to an empty frontmatter object when the cache has none', async () => {
      const component = createComponent();
      const note = makeTFile('note.md');
      const { cacheInstance, processItem } = await captureProcessItem(component);
      cacheInstance.isCacheValid.mockReturnValue(true);
      cacheInstance.getLinks.mockReturnValue([{ displayText: 'd', endOffset: 9, key: 'key', link: 'target.md', original: 'orig', startOffset: 0 }]);
      mockNoteCache(component, { features: [], frontmatterLinks: [] });

      await processItem(note);

      expect(cacheInstance.deleteKey).toHaveBeenCalledWith({ filePath: 'note.md', key: 'key' });
    });
  });

  describe('patchBasesNote', () => {
    it('should patch the note using an existing markdown file', async () => {
      const component = createComponent();
      const existingFile = makeTFile('existing.md');
      setApp(
        component,
        castTo<App>({
          vault: castTo<App['vault']>({
            getMarkdownFiles: vi.fn().mockReturnValue([existingFile])
          })
        })
      );

      await component['patchBasesNote']();

      expect(vi.mocked(getBasesContextConstructor)).toHaveBeenCalledWith(getApp(component));
      expect(vi.mocked(trashSafe)).not.toHaveBeenCalled();
    });

    it('should create and trash a temporary markdown file when none exist', async () => {
      const component = createComponent();
      const temporaryFile = makeTFile('__TEMP__.md');
      const create = vi.fn().mockResolvedValue(temporaryFile);
      setApp(
        component,
        castTo<App>({
          vault: castTo<App['vault']>({
            create,
            getMarkdownFiles: vi.fn().mockReturnValue([])
          })
        })
      );

      await component['patchBasesNote']();

      expect(create).toHaveBeenCalled();
      expect(vi.mocked(trashSafe)).toHaveBeenCalledWith(getApp(component), temporaryFile);
    });
  });
});

function createSourceModeView(): MarkdownView {
  return strictProxy<MarkdownView>({
    getMode: vi.fn().mockReturnValue('source'),
    getState: vi.fn().mockReturnValue({ source: true })
  });
}

describe('cache connection ownership', () => {
  it('disposes replaced caches and publishes only the current cache on the delayed schedule', async () => {
    vi.useFakeTimers();
    try {
      const component = createComponent();
      const original = component['frontmatterMarkdownLinksCache'];
      await component['processAllNotes']();
      const first = component['frontmatterMarkdownLinksCache'];
      await component['processAllNotes']();
      const second = component['frontmatterMarkdownLinksCache'];
      expect(original.dispose).toHaveBeenCalledOnce();
      expect(first.dispose).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(first.publishSeeds).not.toHaveBeenCalled();
      expect(second.publishSeeds).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rebuilds through the ordinary loop and reports both local persistence and optional sharing errors', async () => {
    const asyncFunctions = await import('@mnaoumov/typescript-lib/async');
    const component = createComponent();
    const next = castTo<FrontmatterMarkdownLinksCache>(createMockCacheInstance());
    const localFailure = new Error('local unavailable');
    const sharingFailure = new Error('sharing unavailable');
    vi.mocked(next.init).mockRejectedValue(localFailure);
    vi.mocked(next.adoptSeeds).mockRejectedValue(sharingFailure);
    mockCacheConstructor.mockImplementationOnce(function nextCache(this: object) {
      Object.assign(this, next);
      return this;
    });
    const reports: Promise<unknown>[] = [];
    const report = vi.spyOn(asyncFunctions, 'invokeAsyncSafely').mockImplementation((callback) => {
      const result = callback();
      if (result instanceof Promise) {
        reports.push(result.catch((error: unknown) => error));
      }
    });
    await component['processAllNotes']();
    expect(await Promise.all(reports)).toEqual([localFailure, sharingFailure]);
    expect(loop).toHaveBeenCalled();
    report.mockRestore();
  });

  it.each(['init', 'adoptSeeds'] as const)('stops metadata hydration if unload occurs during %s', async (method) => {
    const controller = new AbortController();
    const component = createComponent({ abortSignalComponent: strictProxy<AbortSignalComponent>({ abortSignal: controller.signal }) });
    const next = castTo<FrontmatterMarkdownLinksCache>(createMockCacheInstance());
    vi.mocked(next[method]).mockImplementationOnce(async () => {
      controller.abort();
      await noopAsync();
    });
    mockCacheConstructor.mockImplementationOnce(function nextCache(this: object) {
      Object.assign(this, next);
      return this;
    });
    vi.mocked(loop).mockClear();
    await component['processAllNotes']();
    expect(loop).not.toHaveBeenCalled();
    if (method === 'init') {
      expect(next.dispose).toHaveBeenCalledOnce();
    }
  });

  it('does not reap unvisited records when unload interrupts the startup loop', async () => {
    const controller = new AbortController();
    const component = createComponent({ abortSignalComponent: strictProxy<AbortSignalComponent>({ abortSignal: controller.signal }) });
    vi.mocked(loop).mockImplementationOnce(async () => {
      controller.abort();
      await noopAsync();
    });
    await component['processAllNotes']();
    expect(component['frontmatterMarkdownLinksCache'].delete).not.toHaveBeenCalled();
    expect(component['seedTimer']).toBeNull();
  });

  it('ignores metadata changes after unload so links cannot be reinserted', async () => {
    const component = createComponent({ abortSignalComponent: strictProxy<AbortSignalComponent>({ abortSignal: AbortSignal.abort() }) });
    await component['processFrontmatterLinksInFile']({ cache: {}, file: makeTFile('alpha.md') });
    expect(component['frontmatterMarkdownLinksCache'].updateFile).not.toHaveBeenCalled();
  });

  it('does not announce changes after unload interrupts a note read', async () => {
    const controller = new AbortController();
    const component = createComponent({ abortSignalComponent: strictProxy<AbortSignalComponent>({ abortSignal: controller.signal }) });
    const app = getApp(component);
    vi.mocked(app.vault.read).mockImplementationOnce(async () => {
      controller.abort();
      await noopAsync();
      return '';
    });
    await component['processFrontmatterLinksInFile']({
      cache: { frontmatter: castTo<FrontMatterCache>({ related: '[Alpha](alpha.md) and [Bravo](bravo.md)' }) },
      file: makeTFile('alpha.md')
    });
    expect(app.metadataCache.trigger).not.toHaveBeenCalledWith('changed', expect.anything(), expect.anything(), expect.anything());
    expect(component['currentlyProcessingFiles'].size).toBe(0);
  });
});
