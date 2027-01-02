import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { UrlValue } from 'obsidian';

import type { LinkFixer } from './link-fixer.ts';

export class UrlValueRenderToPatchComponent extends MonkeyAroundComponent {
  public constructor(private readonly linkFixer: LinkFixer) {
    super();
  }

  public override onload(): void {
    this.registerMethodPatch({
      $object: UrlValue.prototype,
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
