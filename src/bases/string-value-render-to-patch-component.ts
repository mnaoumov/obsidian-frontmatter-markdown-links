import type { App } from 'obsidian';

import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { StringValue } from 'obsidian';

import { didRenderStringValueLinks } from '../links/render-links.ts';

const LINK_SELECTOR = '.external-link, .internal-link';

export class StringValueRenderToPatchComponent extends MonkeyAroundComponent {
  public constructor(private readonly app: App) {
    super();
  }

  public override onload(): void {
    this.registerMethodPatch({
      $object: StringValue.prototype,
      methodName: 'renderTo',
      patchHandler: ({
        fallback,
        originalArguments: [containerEl]
      }) => {
        // The native `StringValue.renderTo` sets the raw string as the container's text, so after
        // the fallback the container text is the value. When it holds embedded links,
        // `didRenderStringValueLinks` empties the container and re-renders text + link spans; otherwise
        // it leaves the native plain-text rendering untouched.
        fallback();

        if (containerEl.matches(LINK_SELECTOR)) {
          // The string is the text of a link that Bases draws. A link in it would be a link inside a link.
          return;
        }

        didRenderStringValueLinks({
          app: this.app,
          containerEl,
          value: containerEl.textContent
        });
      }
    });
  }
}
