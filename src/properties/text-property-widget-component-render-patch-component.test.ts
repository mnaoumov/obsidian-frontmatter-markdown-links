import type { TextPropertyWidgetComponent } from '@obsidian-typings/obsidian-public-latest';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { TextPropertyWidgetComponentRenderPatchComponent } from './text-property-widget-component-render-patch-component.ts';

type RenderFunction = (this: TextPropertyWidgetComponent) => void;

interface RenderPrototype {
  readonly render: RenderFunction;
}

let loadedComponent: null | TextPropertyWidgetComponentRenderPatchComponent = null;

afterEach(() => {
  loadedComponent?.unload();
  loadedComponent = null;
  vi.restoreAllMocks();
});

function callRender(prototype: RenderPrototype, target: TextPropertyWidgetComponent): void {
  castTo<RenderFunction>(prototype.render).call(target);
}

function createTarget(prototype: RenderPrototype, value: string): TextPropertyWidgetComponent {
  const target = Object.create(prototype) as TextPropertyWidgetComponent;
  target.value = value;
  return target;
}

function loadPatch(prototype: RenderPrototype): void {
  // The component patches `getPrototypeOf(textPropertyWidgetComponent).render`, so an instance whose
  // prototype is `proto` makes the patch install on `proto.render`.
  const textPropertyWidgetComponent = Object.create(prototype) as TextPropertyWidgetComponent;
  const component = new TextPropertyWidgetComponentRenderPatchComponent({ textPropertyWidgetComponent });
  component.load();
  loadedComponent = component;
}

describe('TextPropertyWidgetComponentRenderPatchComponent', () => {
  it.each([
    { expected: 'https://example.com', name: 'an angle-bracket external link as its address', value: '<https://example.com>' },
    { expected: 'https://example.com', name: 'an angle-bracket external link with an empty text as its address', value: '[](<https://example.com>)' },
    { expected: '[Text](<https://example.com>)', name: 'an angle-bracket external link with a text unchanged', value: '[Text](<https://example.com>)' },
    { expected: '[Text](<https://example.com>)', name: 'an external embed without its exclamation mark', value: '![Text](<https://example.com>)' },
    { expected: '[[note]]', name: 'an embed without its exclamation mark', value: '![[note]]' },
    { expected: 'plain', name: 'a plain value unchanged', value: 'plain' },
    { expected: '', name: 'an empty value unchanged', value: '' }
  ])('should render $name and keep the value as it was written', ({ expected, value }) => {
    const renderedValues: string[] = [];
    const prototype: RenderPrototype = {
      render(this: TextPropertyWidgetComponent): void {
        renderedValues.push(this.value);
      }
    };
    loadPatch(prototype);

    const target = createTarget(prototype, value);
    callRender(prototype, target);

    expect(renderedValues).toEqual([expected]);
    expect(target.value).toBe(value);
  });

  it('should keep the value as it was written when the render throws', () => {
    const prototype: RenderPrototype = {
      render: vi.fn(() => {
        throw new Error('render failed');
      })
    };
    loadPatch(prototype);

    const target = createTarget(prototype, '![[note]]');

    expect(() => {
      callRender(prototype, target);
    }).toThrow('render failed');
    expect(target.value).toBe('![[note]]');
  });
});
