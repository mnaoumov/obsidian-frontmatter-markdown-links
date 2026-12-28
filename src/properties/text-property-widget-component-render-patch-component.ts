import type { TextPropertyWidgetComponent } from '@obsidian-typings/obsidian-public-latest';

import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { parseLink } from '@mnaoumov/obsidian-lib/parse-link';
import { getPrototypeOf } from '@mnaoumov/typescript-lib/object-utils';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';

interface TextPropertyWidgetComponentRenderPatchComponentConstructorParams {
  readonly textPropertyWidgetComponent: TextPropertyWidgetComponent;
}

export class TextPropertyWidgetComponentRenderPatchComponent extends MonkeyAroundComponent {
  private readonly textPropertyWidgetComponent: TextPropertyWidgetComponent;

  public constructor(params: TextPropertyWidgetComponentRenderPatchComponentConstructorParams) {
    super();
    this.textPropertyWidgetComponent = params.textPropertyWidgetComponent;
  }

  public override onload(): void {
    this.registerMethodPatch({
      $object: getPrototypeOf(this.textPropertyWidgetComponent),
      methodName: 'render',
      patchHandler: ({
        fallback,
        originalThis
      }) => {
        const { value } = originalThis;
        originalThis.value = getValueToRender(value);
        try {
          fallback();
        } finally {
          // The widget puts its `value` back into the editor when an edit is canceled, and the next commit saves
          // what the editor holds, so the converted form must not outlive the render.
          originalThis.value = value;
        }
      }
    });
  }
}

/**
 * Converts a link Obsidian does not draw by itself into one it does.
 *
 * Obsidian draws `[Text](<https://example.com>)` as it is, so only an angle-bracket link without a text is
 * replaced with its address.
 */
function getValueToRender(value: string): string {
  const parseLinkResult = parseLink(value);
  // The alias of `<https://example.com>` is its own address, so it is told apart by its opening bracket.
  const hasText = parseLinkResult?.alias !== undefined && !parseLinkResult.raw.startsWith('<');
  if (parseLinkResult?.isExternal && parseLinkResult.hasAngleBrackets && !hasText) {
    return ensureNonNullable(parseLinkResult.encodedUrl);
  }

  return parseLinkResult?.isEmbed ? parseLinkResult.raw.slice(1) : value;
}
