# Frontmatter Markdown Links

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-frontmatter-markdown-links)](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27frontmatter-markdown-links%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/frontmatter-markdown-links) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-frontmatter-markdown-links?label=Obsidian)](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links)

Makes every link in a property a real link, even when one value holds several, so each one opens, resolves and counts as a backlink.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/blob/HEAD/images/films/multi-link-property.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-frontmatter-markdown-links/HEAD/images/films/multi-link-property.png"><img src="images/films/multi-link-property.gif" alt="A property holding two links shows each as a link, a click on Chapter two opens that note, and its Backlinks pane lists the note whose property links to it" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- Each link in a value holding several links becomes its own link, wikilinks and markdown links alike.
- Every link in the properties is clickable in Source mode, Live Preview and Reading.
- Those links resolve and count as backlinks on their targets.
- Paths with spaces work percent-encoded or in angle brackets, and embeds work too.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/frontmatter-markdown-links) and enable it.
2. Give a note a property holding several links, such as `related: "[[Prologue]] and [Chapter two](<Chapter two.md>)"`, and click either link.

The documentation is an interactive demo vault, with buttons that turn the plugin off and on so you can see the difference. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/), with nothing installed.
2. Running the `Frontmatter Markdown Links: Open demo vault` command, on desktop.
3. Downloading `frontmatter-markdown-links-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/releases).

## Feature tour

### Several links in one property

Obsidian treats a property whose whole value is one link as a link, but draws a value holding several links as one broken link. This plugin draws each link in it on its own, with the text between them kept as text. In Source mode, where Obsidian leaves the properties (the YAML frontmatter at the top of the note) as plain YAML, it makes every link clickable too.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="Several links in one property become real links" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Frontmatter markdown links](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/guides/frontmatter-markdown-links/)

### Backlinks

A link inside a value holding several links does not count as a backlink in Obsidian. This plugin resolves each one, so the target note lists the source in its Backlinks pane, like a link written in the note body.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="And the target counts them as backlinks" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Backlinks](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/guides/backlinks/)

### Renames

On a rename, this plugin steers Obsidian's own link update to the renamed link alone, and leaves the rest of a multi-link value as you wrote it. Rename and delete handling itself belongs to [Advanced Rename and Delete Handler](https://github.com/mnaoumov/obsidian-advanced-rename-and-delete-handler) since version 3.0.0, which this plugin offers to install once.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-3.png"><img src="images/screenshots/screenshot-desktop-3.png" alt="Rename handling now lives in a companion plugin" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Settings](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/guides/settings/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/): the demo vault as a website, one guide per feature.
- [Frontmatter markdown links](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/guides/frontmatter-markdown-links/): every link form the plugin understands, quoting and lists.
- [Backlinks](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/guides/backlinks/): which property links count as backlinks, and why.
- [Settings](https://mnaoumov.dev/obsidian-frontmatter-markdown-links/guides/settings/): every option, cache sharing, and where rename handling went.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `frontmatter-markdown-links`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-frontmatter-markdown-links).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Frontmatter Markdown Links` differs |
| --- | --- | --- |
| [`Frontmatter Link Repair`](https://community.obsidian.md/plugins/frontmatter-link-repair) | Finds unquoted wikilinks in properties; previews and applies quoting rewrites; keeps restore copies | Complementary to `Frontmatter Link Repair`: makes property links work as written, without rewriting note text |
| [`Frontmatter Links`](https://github.com/Trikzon/obsidian-frontmatter-links) | Archived and unlisted; renders property links in the editor; optional hidden quotes; graph toggle | Supersedes `Frontmatter Links`: covers its link rendering; adds: each link of a multi-link value on its own; the Properties panel and Bases |

Last searched for similar plugins on 2026-11-27.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `Frontmatter Markdown Links: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in. `Frontmatter Markdown Links: Request a feature` opens the feature request form with the plugin version filled in, and `Frontmatter Markdown Links: Start a discussion` opens a new question in the repository's Discussions.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-frontmatter-markdown-links/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
