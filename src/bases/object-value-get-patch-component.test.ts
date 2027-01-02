import {
  ListValue,
  NullValue,
  ObjectValue,
  Value
} from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { ObjectValueGetPatchComponent } from './object-value-get-patch-component.ts';

let loadedComponent: null | ObjectValueGetPatchComponent = null;

afterEach(() => {
  loadedComponent?.unload();
  loadedComponent = null;
});

function loadPatch(): void {
  loadedComponent = new ObjectValueGetPatchComponent();
  loadedComponent.load();
}

describe('ObjectValueGetPatchComponent', () => {
  it('should read a Markdown link as the value Bases reads as a link', () => {
    loadPatch();
    const objectValue = ObjectValue.create__({ key: '[alias](some/note.md)' });

    expect(objectValue.get('key').toString()).toBe('[[some/note.md|alias]]');
  });

  it('should read the links of a list', () => {
    loadPatch();
    const objectValue = ObjectValue.create__({ key: ['[alias](some/note.md)', '[Example](https://example.com)'] });

    const listValue = objectValue.get('key') as ListValue;

    expect(listValue).toBeInstanceOf(ListValue);
    expect(listValue.get(0).toString()).toBe('[[some/note.md|alias]]');
    expect(listValue.get(1).toString()).toBe('https://example.com');
  });

  it('should read an external link with a text as equal values every time', () => {
    loadPatch();
    const objectValue = ObjectValue.create__({ key: '[Example](https://example.com)' });

    const firstValue = objectValue.get('key');

    expect(firstValue.toString()).toBe('https://example.com');
    expect(Value.equals(firstValue, objectValue.get('key'))).toBe(true);
  });

  it.each(['tags', 'Tags'])('should leave %s to Obsidian', (key) => {
    loadPatch();
    const objectValue = ObjectValue.create__({ [key]: ['tag', '[Example](https://example.com)'] });

    expect((objectValue.get(key) as ListValue).get(1).toString()).toBe('[Example](https://example.com)');
  });

  it('should keep the raw property unchanged', () => {
    loadPatch();
    const objectValue = ObjectValue.create__({ key: '[alias](some/note.md)' });

    objectValue.get('key');

    expect(objectValue.data['key']).toBe('[alias](some/note.md)');
  });

  it('should keep the raw property unchanged when the original get throws', () => {
    loadPatch();
    const objectValue = ObjectValue.create__({ key: '[alias](some/note.md)' });
    const error = new Error('boom');
    objectValue.lazyEvaluator = vi.fn().mockImplementation(() => {
      throw error;
    });

    expect(() => objectValue.get('key')).toThrow(error);
    expect(objectValue.data['key']).toBe('[alias](some/note.md)');
  });

  it('should not add a missing property to the keys of the object when it is read', () => {
    loadPatch();
    const objectValue = ObjectValue.create__({ key: 'value' });

    expect(objectValue.get('missing')).toBe(NullValue.value);
    expect(objectValue.keys()).toEqual(['key']);
  });

  it('should restore the original get on unload', () => {
    loadPatch();
    loadedComponent?.unload();
    const objectValue = ObjectValue.create__({ key: '[alias](some/note.md)' });

    expect(objectValue.get('key').toString()).toBe('[alias](some/note.md)');
  });
});
