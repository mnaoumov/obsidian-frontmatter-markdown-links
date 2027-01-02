import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { ListValue } from 'obsidian';

import type { LinkFixer } from './link-fixer.ts';

export class ListValueRenderToPatchComponent extends MonkeyAroundComponent {
  public constructor(private readonly linkFixer: LinkFixer) {
    super();
  }

  public override onload(): void {
    this.registerMethodPatch({
      $object: ListValue.prototype,
      methodName: 'renderTo',
      patchHandler: ({
        fallback,
        originalArguments: [containerEl]
      }) => {
        fallback();
        this.linkFixer.fixExternalLinks(containerEl);
      }
    });
  }
}
