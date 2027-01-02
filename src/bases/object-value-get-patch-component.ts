import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { ObjectValue } from 'obsidian';

import { convertMarkdownLinks } from './convert-markdown-links.ts';

const TAGS_KEY = 'tags';

/**
 * Makes Bases read the Markdown links of a note's properties as links. Bases holds the properties of a
 * note in an `ObjectValue`, which turns a raw property into a `Value` in `get`.
 */
export class ObjectValueGetPatchComponent extends MonkeyAroundComponent {
  public override onload(): void {
    this.registerMethodPatch({
      $object: ObjectValue.prototype,
      methodName: 'get',
      patchHandler: ({
        fallback,
        originalArguments: [key],
        originalThis
      }) => {
        // Writing a missing key, even to put `undefined` back, would add it to the keys of the note.
        // Bases reads `tags` as a list of tags only when every item is a string, and a tag is never a link.
        if (!Object.hasOwn(originalThis.data, key) || key.toLowerCase() === TAGS_KEY) {
          return fallback();
        }

        const value = originalThis.data[key];

        try {
          originalThis.data[key] = convertMarkdownLinks(value);
          return fallback();
        } finally {
          originalThis.data[key] = value;
        }
      }
    });
  }
}
