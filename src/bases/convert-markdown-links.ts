import { generateRawMarkdownLink } from '@mnaoumov/obsidian-lib/link';
import { parseLink } from '@mnaoumov/obsidian-lib/parse-link';
import {
  StringValue,
  UrlValue
} from 'obsidian';

/**
 * Converts the Markdown links of a raw property into what Bases reads as links: an internal link into a
 * wikilink, and an external link into its URL. An external link with a text becomes a `UrlValue`, because
 * Bases has no string form for it. Bases takes a `Value` in a raw property as it is.
 *
 * @param value - The raw property.
 * @returns The converted property, or the same value when it holds no Markdown link.
 */
export function convertMarkdownLinks(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => convertMarkdownLinks(item));
  }

  if (typeof value !== 'string') {
    return value;
  }

  const parseLinkResult = parseLink(value);
  if (!parseLinkResult || parseLinkResult.isWikilink) {
    return value;
  }

  if (!parseLinkResult.isExternal) {
    return generateRawMarkdownLink({
      alias: parseLinkResult.alias,
      isWikilink: true,
      url: parseLinkResult.url
    });
  }

  if (parseLinkResult.alias === undefined) {
    return parseLinkResult.url;
  }

  const urlValue = new UrlValue(parseLinkResult.url);
  urlValue.display = new StringValue(parseLinkResult.alias);
  return urlValue;
}
