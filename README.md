# pi-user-prompt-style

A lightweight, zero-dependency Pi extension that styles user messages with a clean background-free layout, a customizable prefix marker (dots, symbols, or emojis), and multi-line guide rails so the start and end of every prompt are clear at a glance.

```text
Single-line:
💬 Commit and push

Multi-line:
💬 Refactor this module:
│  1. Extract pure formatting helpers
│  2. Add edge-case unit tests
╰  Update README
```

## Features

- **Works with any Pi theme out of the box** — removes the user-message background block without editing your theme JSON.
- **Any marker, including wide emojis** — supports `●`, `❯`, `•`, `💬`, `✨`, `👤`, etc., using `visibleWidth` for exact hanging indentation.
- **Clear multi-line boundaries** — single-line messages stay minimal; multi-line messages (including blank lines and Markdown code blocks) draw muted `│` / `╰` tree rails.
- **Compatible with `pi-open-tui`** — preserves raw message text, bottom padding row, and OSC 133 zone markers so `[Copy]` buttons keep working.
- **Reload-safe** — idempotent prototype wrapper that cleanly restores Pi's original `UserMessageComponent` on `session_shutdown`.

## Install

From GitHub (recommended):

```bash
pi install git:github.com/yuyedaidao/pi-user-prompt-style
```

Pin a release tag:

```bash
pi install git:github.com/yuyedaidao/pi-user-prompt-style@v0.1.0
```

From a local directory:

```bash
pi install /path/to/pi-user-prompt-style
```

Or add the path to `packages` in `~/.pi/agent/settings.json` and run `/reload`.

## Configuration

Zero configuration is required. To customize, create `~/.pi/agent/user-prompt-style.json` (user-global) or `.pi/user-prompt-style.json` (project override):

```json
{
  "enabled": true,
  "marker": "💬",
  "markerColor": "none",
  "continuation": "tree",
  "continuationColor": "borderMuted",
  "background": "none",
  "gap": 1
}
```

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Turn the extension on or off. |
| `marker` | `"💬"` | Prefix string (symbol, ASCII, or emoji). Set `""` to omit the marker. |
| `markerColor` | `"none"` | Pi theme color token (e.g. `"accent"`, `"success"`, `"muted"`, `"warning"`), or `"none"` to skip foreground tinting (default, preserves color emojis). |
| `continuation` | `"tree"` | Multi-line guide style: `"tree"` (`│` + closing `╰`), `"bar"` (`│` on all continuation lines), or `"none"` (hanging spaces only). |
| `continuationColor` | `"borderMuted"` | Pi theme color token for continuation rails, or `"none"`. |
| `background` | `"none"` | `"none"` removes `userMessageBg`; `"theme"` keeps the active theme's background. |
| `gap` | `1` | Spaces between the marker and message text (non-negative integer). |
| `paddingX` | *(auto)* | Optional left margin in columns; defaults to Pi's `outputPad` setting. |

### Minimal dot example

```json
{
  "marker": "●",
  "markerColor": "accent",
  "continuation": "tree"
}
```

### Note for `pi-open-tui` users

`pi-open-tui`'s fullscreen `[Copy]` button wraps its label with `theme.bg("userMessageBg", "[Copy]")`. If you want `[Copy]` itself to also have a transparent background, set `"userMessageBg": ""` in your active Pi theme JSON.

## Development

```bash
npm test
```

## License

MIT
