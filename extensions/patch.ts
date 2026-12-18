import type { UserPromptStyleConfig } from "./config.ts";
import { computeLayout, decorateUserMessageLines } from "./format.ts";

const PATCH_KEY = Symbol.for("pi-user-prompt-style.patch");

export interface ThemeLike {
	fg(color: string, text: string): string;
}

export interface MarkdownLike {
	paddingX: number;
	paddingY: number;
	defaultTextStyle?: {
		color?: (text: string) => string;
		bgColor?: (text: string) => string;
	};
	render(width: number): string[];
}

export interface UserMessageLike {
	outputPad?: number;
	children?: unknown[];
	rebuild(): void;
}

interface PatchState {
	active: boolean;
	config: UserPromptStyleConfig;
	getTheme: () => ThemeLike | undefined;
	measureWidth: (str: string) => number;
	origRebuild: (this: UserMessageLike) => void;
}

export type PatchableProto = {
	rebuild: (this: UserMessageLike) => void;
	[PATCH_KEY]?: PatchState;
};

function isMarkdownLike(child: unknown): child is MarkdownLike {
	return (
		typeof child === "object" &&
		child !== null &&
		typeof (child as MarkdownLike).render === "function" &&
		typeof (child as MarkdownLike).paddingX === "number"
	);
}

function makeColorizer(
	getTheme: () => ThemeLike | undefined,
	token: string,
): ((text: string) => string) | undefined {
	if (!token || token === "none") return undefined;
	return (text: string) => {
		const theme = getTheme();
		if (!theme) return text;
		try {
			return theme.fg(token, text);
		} catch {
			return text;
		}
	};
}

function wrapMarkdownChild(
	userMsg: UserMessageLike,
	markdown: MarkdownLike,
	state: PatchState,
): void {
	const origRender = markdown.render.bind(markdown);
	const origBgColor = markdown.defaultTextStyle?.bgColor;

	// Clear inner horizontal padding & bgColor so full-width decoration controls margins and background cleanly.
	markdown.paddingX = 0;
	if (markdown.defaultTextStyle) {
		markdown.defaultTextStyle.bgColor = undefined;
	}

	let cachedWidth = -1;
	let cachedRaw: string[] | undefined;
	let cachedConfig: UserPromptStyleConfig | undefined;
	let cachedLines: string[] | undefined;

	markdown.render = function (width: number): string[] {
		if (!state.active || !state.config.enabled) {
			return origRender(width);
		}

		const cfg = state.config;
		const leftPad = cfg.paddingX ?? (typeof userMsg.outputPad === "number" ? userMsg.outputPad : 1);
		const layout = computeLayout(width, leftPad, cfg.marker, cfg.gap, state.measureWidth);
		const rawLines = origRender(layout.innerWidth);

		if (cachedLines && cachedWidth === width && cachedRaw === rawLines && cachedConfig === cfg) {
			return cachedLines;
		}

		const applyBackground =
			cfg.background === "theme" && origBgColor
				? (line: string, targetWidth: number) => {
						const pad = Math.max(0, targetWidth - state.measureWidth(line));
						return origBgColor(line + " ".repeat(pad));
					}
				: undefined;

		const decorated = decorateUserMessageLines(rawLines, {
			width,
			leftPad,
			marker: cfg.marker,
			gap: cfg.gap,
			continuation: cfg.continuation,
			paddingY: typeof markdown.paddingY === "number" ? markdown.paddingY : 1,
			measureWidth: state.measureWidth,
			styleMarker: makeColorizer(state.getTheme, cfg.markerColor),
			styleContinuation: makeColorizer(state.getTheme, cfg.continuationColor),
			applyBackground,
		});

		cachedWidth = width;
		cachedRaw = rawLines;
		cachedConfig = cfg;
		cachedLines = decorated;
		return decorated;
	};
}

/**
 * Idempotently patches `proto.rebuild` so every built `UserMessageComponent`
 * decorates its inner `Markdown` output while leaving `UserMessageComponent.prototype.render`
 * (OSC 133 and `pi-open-tui` `[Copy]`) intact regardless of extension load order.
 */
export function installUserPromptStyle(
	proto: PatchableProto,
	config: UserPromptStyleConfig,
	getTheme: () => ThemeLike | undefined,
	measureWidth: (str: string) => number,
): () => void {
	const existing = proto[PATCH_KEY];
	if (existing) {
		existing.active = true;
		existing.config = config;
		existing.getTheme = getTheme;
		existing.measureWidth = measureWidth;
		return () => uninstallUserPromptStyle(proto);
	}

	const origRebuild = proto.rebuild;
	const state: PatchState = {
		active: true,
		config,
		getTheme,
		measureWidth,
		origRebuild,
	};
	proto[PATCH_KEY] = state;

	proto.rebuild = function (this: UserMessageLike) {
		origRebuild.call(this);
		if (!state.active || !state.config.enabled) return;
		const child = this.children?.[0];
		if (isMarkdownLike(child)) {
			wrapMarkdownChild(this, child, state);
		}
	};

	return () => uninstallUserPromptStyle(proto);
}

/**
 * Cleanly restores the original `rebuild` method and disables the patch.
 */
export function uninstallUserPromptStyle(proto: PatchableProto): void {
	const state = proto[PATCH_KEY];
	if (!state) return;
	state.active = false;
	proto.rebuild = state.origRebuild;
	delete proto[PATCH_KEY];
}
