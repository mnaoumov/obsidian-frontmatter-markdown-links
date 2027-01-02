import {
  App,
  ListValue,
  RenderContext,
  UrlValue
} from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  describe,
  expect,
  it
} from 'vitest';

import { LinkFixer } from './link-fixer.ts';
import { ListValueRenderToPatchComponent } from './list-value-render-to-patch-component.ts';

let loadedComponent: ListValueRenderToPatchComponent | null = null;

afterEach(() => {
  loadedComponent?.unload();
  loadedComponent = null;
});

describe('ListValueRenderToPatchComponent', () => {
  it('should render the external link that the placeholder URL stands for', () => {
    const linkFixer = new LinkFixer();
    loadedComponent = new ListValueRenderToPatchComponent(linkFixer);
    loadedComponent.load();
    const placeholder = linkFixer.patchLink('[Example](https://example.com)') as string;
    const containerEl = createDiv();

    ListValue.create__([UrlValue.create2__(placeholder)]).renderTo(containerEl, RenderContext.create__(App.createConfigured__()));

    const aEl = containerEl.querySelector('a');
    expect(aEl?.href).toBe('https://example.com/');
    expect(aEl?.textContent).toBe('Example');
  });
});
