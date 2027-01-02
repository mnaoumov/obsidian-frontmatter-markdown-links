import {
  StringValue,
  UrlValue
} from 'obsidian';
import {
  describe,
  expect,
  it
} from 'vitest';

import { convertMarkdownLinks } from './convert-markdown-links.ts';

describe('convertMarkdownLinks', () => {
  it.each([42, null, undefined, 'plain text', '[[some/note]]', 'https://example.com'])('should return %j unchanged', (value) => {
    expect(convertMarkdownLinks(value)).toBe(value);
  });

  it('should convert an internal Markdown link with a text to a wikilink with that text', () => {
    expect(convertMarkdownLinks('[alias](some/note.md)')).toBe('[[some/note.md|alias]]');
  });

  it('should convert an internal Markdown link without a text to a wikilink without a text', () => {
    expect(convertMarkdownLinks('[](some/note.md)')).toBe('[[some/note.md]]');
  });

  it('should convert an external Markdown link without a text to its URL', () => {
    expect(convertMarkdownLinks('[](https://example.com)')).toBe('https://example.com');
  });

  it('should convert an external Markdown link with a text to a URL value that displays the text', () => {
    const urlValue = convertMarkdownLinks('[Example](https://example.com)') as UrlValue;

    expect(urlValue).toBeInstanceOf(UrlValue);
    expect(urlValue.toString()).toBe('https://example.com');
    expect(urlValue.display).toBeInstanceOf(StringValue);
    expect(urlValue.display?.toString()).toBe('Example');
  });

  it('should convert the links of a list and of the lists in it', () => {
    expect(convertMarkdownLinks(['plain', '[alias](some/note.md)', ['[](https://example.com)']])).toEqual([
      'plain',
      '[[some/note.md|alias]]',
      ['https://example.com']
    ]);
  });
});
