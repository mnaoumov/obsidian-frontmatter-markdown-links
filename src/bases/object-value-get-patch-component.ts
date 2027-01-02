import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { ObjectValue } from 'obsidian';

import type { LinkFixer } from './link-fixer.ts';

/**
 * Makes Bases read the Markdown links of a note's properties as links. Bases holds the properties of a
 * note in an `ObjectValue`, which turns a raw property into a `Value` in `get`.
 */
export class ObjectValueGetPatchComponent extends MonkeyAroundComponent {
  public constructor(private readonly linkFixer: LinkFixer) {
    super();
  }

  public override onload(): void {
    this.registerMethodPatch({
      $object: ObjectValue.prototype,
      methodName: 'get',
      patchHandler: ({
        fallback,
        originalArguments: [key],
        originalThis
      }) => {
        if (!Object.hasOwn(originalThis.data, key)) {
          // Writing the key, even to put `undefined` back, would add it to the keys of the note.
          return fallback();
        }

        const value = originalThis.data[key];

        try {
          originalThis.data[key] = this.linkFixer.patchLink(value);
          return fallback();
        } finally {
          originalThis.data[key] = value;
        }
      }
    });
  }
}
