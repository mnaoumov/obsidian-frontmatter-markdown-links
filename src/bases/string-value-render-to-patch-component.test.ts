import {
  App,
  RenderContext,
  StringValue
} from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  describe,
  expect,
  it
} from 'vitest';

import { StringValueRenderToPatchComponent } from './string-value-render-to-patch-component.ts';

let loadedComponent: null | StringValueRenderToPatchComponent = null;

afterEach(() => {
  loadedComponent?.unload();
  loadedComponent = null;
});

function renderPatched(data: string, containerEl: HTMLElement = createDiv()): HTMLElement {
  const app = App.createConfigured__();
  loadedComponent = new StringValueRenderToPatchComponent(app.asOriginalType__());
  loadedComponent.load();

  StringValue.create__(data).renderTo(containerEl, RenderContext.create__(app));
  return containerEl;
}

describe('StringValueRenderToPatchComponent', () => {
  it('should leave the native plain-text rendering untouched for a string with no links', () => {
    const containerEl = renderPatched('no links here');

    expect(containerEl.textContent).toBe('no links here');
    expect(containerEl.querySelector('[data-frontmatter-markdown-links-link-data]')).toBeNull();
  });

  it('should re-render embedded wikilinks as internal links for mixed text', () => {
    const containerEl = renderPatched('text [[target]]');

    const linkEl = containerEl.querySelector('[data-frontmatter-markdown-links-link-data]');
    expect(linkEl?.classList.contains('internal-link')).toBe(true);
    expect(containerEl.textContent).toContain('text ');
  });

  it.each(['external-link', 'internal-link'])('should leave the text of an %s plain when it holds a link itself', (cls) => {
    const containerEl = renderPatched('https://example.com', createEl('a', { cls }));

    expect(containerEl.textContent).toBe('https://example.com');
    expect(containerEl.childElementCount).toBe(0);
  });
});
