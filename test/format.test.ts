import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { DEFAULT_CONFIG, loadConfig, normalizeConfig } from "../extensions/config.ts";
import { computeLayout, decorateUserMessageLines } from "../extensions/format.ts";
import {
	installUserPromptStyle,
	type MarkdownLike,
	type PatchableProto,
	uninstallUserPromptStyle,
	type UserMessageLike,
} from "../extensions/patch.ts";

// Minimal terminal display width helper for pure tests (strips ANSI/OSC, counts common wide emojis/CJK as 2 cols).
const ANSI_OSC_RE = /\x1b\][^\x07]*\x07|\x1b\[[0-9;]*m/g;
const WIDE_CHAR_RE = /[\u{1F300}-\u{1FAFF}\u{4E00}-\u{9FFF}]/u;

function testWidth(str: string): number {
	const stripped = str.replace(ANSI_OSC_RE, "");
	let w = 0;
	for (const ch of stripped) {
		if (ch === "\uFE0F") continue;
		w += WIDE_CHAR_RE.test(ch) ? 2 : 1;
	}
	return w;
}

describe("decorateUserMessageLines", () => {
	it("renders a single-line message with marker and no continuation rails", () => {
		const raw = [" ".repeat(16), "hello world     ", " ".repeat(16)];
		const out = decorateUserMessageLines(raw, {
			width: 20,
			leftPad: 1,
			marker: "●",
			gap: 1,
			continuation: "tree",
			measureWidth: testWidth,
		});

		assert.equal(out.length, 3);
		assert.equal(out[0], " ".repeat(20));
		assert.equal(out[1], " ● hello world      ");
		assert.equal(out[2], " ".repeat(20));
		assert.equal(testWidth(out[1]!), 20);
	});

	it("renders multi-line tree guide rails (│ middle + ╰ last) including blank lines and code blocks", () => {
		const raw = [
			" ".repeat(26),
			"Refactor this module:     ",
			"                          ",
			"```ts                     ",
			"const x = 1;              ",
			"```                       ",
			" ".repeat(26),
		];
		const out = decorateUserMessageLines(raw, {
			width: 30,
			leftPad: 1,
			marker: "●",
			gap: 1,
			continuation: "tree",
			measureWidth: testWidth,
		});

		assert.equal(out.length, 7);
		assert.equal(out[1]!.trimEnd(), " ● Refactor this module:");
		assert.equal(out[2]!.trimEnd(), " │");
		assert.equal(out[3]!.trimEnd(), " │ ```ts");
		assert.equal(out[4]!.trimEnd(), " │ const x = 1;");
		assert.equal(out[5]!.trimEnd(), " ╰ ```");
		for (const line of out) {
			assert.equal(testWidth(line), 30);
		}
	});

	it("supports bar and none continuation styles", () => {
		const raw = ["", "line 1", "line 2", "line 3", ""];

		const bar = decorateUserMessageLines(raw, {
			width: 16,
			leftPad: 1,
			marker: "❯",
			gap: 1,
			continuation: "bar",
			measureWidth: testWidth,
		});
		assert.equal(bar[1]!.trimEnd(), " ❯ line 1");
		assert.equal(bar[2]!.trimEnd(), " │ line 2");
		assert.equal(bar[3]!.trimEnd(), " │ line 3");

		const none = decorateUserMessageLines(raw, {
			width: 16,
			leftPad: 1,
			marker: "❯",
			gap: 1,
			continuation: "none",
			measureWidth: testWidth,
		});
		assert.equal(none[1]!.trimEnd(), " ❯ line 1");
		assert.equal(none[2]!.trimEnd(), "   line 2");
		assert.equal(none[3]!.trimEnd(), "   line 3");
	});

	it("aligns wide 2-column emoji markers across first, middle, and last lines", () => {
		const raw = ["", "First", "Middle", "Last", ""];
		const out = decorateUserMessageLines(raw, {
			width: 20,
			leftPad: 1,
			marker: "💬",
			gap: 1,
			continuation: "tree",
			measureWidth: testWidth,
		});

		// Column index of content text must be identical (1 leftPad + 2 emoji + 1 gap = 4) on every row.
		const firstCol = testWidth(out[1]!.slice(0, out[1]!.indexOf("First")));
		const middleCol = testWidth(out[2]!.slice(0, out[2]!.indexOf("Middle")));
		const lastCol = testWidth(out[3]!.slice(0, out[3]!.indexOf("Last")));
		assert.equal(firstCol, 4);
		assert.equal(middleCol, 4);
		assert.equal(lastCol, 4);
		assert.equal(out[2]!.trimEnd(), " │  Middle");
		assert.equal(out[3]!.trimEnd(), " ╰  Last");
	});

	it("supports empty marker (background removal only, no prefix or rails)", () => {
		const raw = ["", "first", "second", ""];
		const out = decorateUserMessageLines(raw, {
			width: 12,
			leftPad: 1,
			marker: "",
			gap: 1,
			continuation: "tree",
			measureWidth: testWidth,
		});
		assert.equal(out[1]!.trimEnd(), " first");
		assert.equal(out[2]!.trimEnd(), " second");
	});

	it("preserves leading OSC 133 prompt zone markers at the start of lines", () => {
		const raw = [
			"\x1b]133;A\x07",
			"hello",
			"\x1b]133;B\x07\x1b]133;C\x07",
		];
		const out = decorateUserMessageLines(raw, {
			width: 12,
			leftPad: 1,
			marker: "●",
			gap: 1,
			continuation: "tree",
			measureWidth: testWidth,
		});

		assert.ok(out[0]!.startsWith("\x1b]133;A\x07"));
		assert.ok(out[2]!.startsWith("\x1b]133;B\x07\x1b]133;C\x07"));
		assert.equal(out[1]!.trimEnd(), " ● hello");
	});

	it("handles empty input and ultra-narrow widths without throwing", () => {
		assert.deepEqual(
			decorateUserMessageLines([], {
				width: 10,
				leftPad: 1,
				marker: "●",
				gap: 1,
				continuation: "tree",
				measureWidth: testWidth,
			}),
			[],
		);

		const layout = computeLayout(2, 1, "💬", 1, testWidth);
		assert.equal(layout.innerWidth, 1);

		const narrow = decorateUserMessageLines(["", "a", "b", ""], {
			width: 2,
			leftPad: 1,
			marker: "💬",
			gap: 1,
			continuation: "tree",
			measureWidth: testWidth,
		});
		assert.equal(narrow.length, 4);
	});
});

describe("config normalization and loading", () => {
	it("falls back to defaults on invalid types, negative numbers, and strips marker newlines", () => {
		const cfg = normalizeConfig({
			enabled: "yes",
			marker: "✨\nInjected",
			markerColor: "   ",
			continuation: "invalid",
			background: "solid",
			gap: -3,
			paddingX: -1,
		});

		assert.equal(cfg.enabled, DEFAULT_CONFIG.enabled);
		assert.equal(cfg.marker, "✨Injected");
		assert.equal(cfg.markerColor, DEFAULT_CONFIG.markerColor);
		assert.equal(cfg.continuation, DEFAULT_CONFIG.continuation);
		assert.equal(cfg.background, DEFAULT_CONFIG.background);
		assert.equal(cfg.gap, DEFAULT_CONFIG.gap);
		assert.equal(cfg.paddingX, undefined);
	});

	it("merges global and project configs and warns on malformed JSON", () => {
		const dir = mkdtempSync(join(tmpdir(), "pi-user-prompt-style-"));
		try {
			const agentDir = join(dir, "agent");
			const projectDir = join(dir, "project");
			mkdirSync(agentDir, { recursive: true });
			mkdirSync(join(projectDir, ".pi"), { recursive: true });

			writeFileSync(
				join(agentDir, "user-prompt-style.json"),
				JSON.stringify({ marker: "💬", markerColor: "none", gap: 2 }),
			);
			writeFileSync(
				join(projectDir, ".pi", "user-prompt-style.json"),
				JSON.stringify({ continuation: "bar" }),
			);

			const warnings: string[] = [];
			const merged = loadConfig(projectDir, agentDir, (m) => warnings.push(m));
			assert.equal(warnings.length, 0);
			assert.equal(merged.marker, "💬");
			assert.equal(merged.markerColor, "none");
			assert.equal(merged.gap, 2);
			assert.equal(merged.continuation, "bar");

			// Malformed project JSON warns and preserves global settings
			writeFileSync(join(projectDir, ".pi", "user-prompt-style.json"), "{ bad json");
			const fallback = loadConfig(projectDir, agentDir, (m) => warnings.push(m));
			assert.equal(warnings.length, 1);
			assert.equal(fallback.marker, "💬");
			assert.equal(fallback.continuation, "tree");
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("installUserPromptStyle / uninstallUserPromptStyle", () => {
	class MockUserMessage implements UserMessageLike {
		outputPad = 1;
		children: MarkdownLike[] = [];
		text: string;

		constructor(text: string) {
			this.text = text;
			this.rebuild();
		}

		rebuild(): void {
			const text = this.text;
			const md: MarkdownLike = {
				paddingX: this.outputPad,
				paddingY: 1,
				defaultTextStyle: {
					color: (s) => s,
					bgColor: (s) => `<bg>${s}</bg>`,
				},
				render(width: number): string[] {
					const bg = md.defaultTextStyle?.bgColor;
					const pad = (line: string) => {
						const full = line + " ".repeat(Math.max(0, width - line.length));
						return bg ? bg(full) : full;
					};
					return [pad(""), ...text.split("\n").map(pad), pad("")];
				},
			};
			this.children = [md];
		}

		render(width: number): string[] {
			return this.children[0]!.render(width);
		}
	}

	it("is idempotent across repeated installs (no double prefix) and cleanly restores on uninstall", () => {
		const proto = MockUserMessage.prototype as unknown as PatchableProto;
		const originalRebuild = proto.rebuild;
		const theme = { fg: (color: string, text: string) => `[${color}:${text}]` };

		// Simulate multiple /reload cycles without shutdown
		installUserPromptStyle(proto, DEFAULT_CONFIG, () => theme, testWidth);
		installUserPromptStyle(proto, DEFAULT_CONFIG, () => theme, testWidth);

		const msg = new MockUserMessage("Hello\nWorld");
		const lines = msg.render(24);
		assert.equal(lines[1]!.trimEnd(), " 💬 Hello");
		assert.equal(lines[2]!.trimEnd(), " [borderMuted:╰]  World");
		// Background removed by default
		assert.ok(!lines[1]!.includes("<bg>"));

		// Uninstall restores original prototype method and disables active wrapper
		uninstallUserPromptStyle(proto);
		assert.equal(proto.rebuild, originalRebuild);

		const restored = new MockUserMessage("Plain");
		const restoredLines = restored.render(10);
		assert.ok(restoredLines[1]!.includes("<bg>"));
		assert.ok(!restoredLines[1]!.includes("💬"));
	});
});
