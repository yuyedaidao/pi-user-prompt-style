import type { ContinuationStyle } from "./config.ts";

export interface FormatLayout {
	leftPad: number;
	rightPad: number;
	markerWidth: number;
	prefixWidth: number;
	innerWidth: number;
}

export interface DecorateOptions {
	width: number;
	leftPad: number;
	marker: string;
	gap: number;
	continuation: ContinuationStyle;
	/** Vertical padding lines at top and bottom of input `lines` (Markdown default is 1). */
	paddingY?: number;
	/** Measure terminal display width of a string (injectable for pure testing; defaults to string length). */
	measureWidth: (str: string) => number;
	/** Style function for the marker glyph. */
	styleMarker?: (marker: string) => string;
	/** Style function for continuation rails (`│`, `╰`). */
	styleContinuation?: (glyph: string) => string;
	/** Optional full-line background wrapper when `background === "theme"`. */
	applyBackground?: (line: string, width: number) => string;
}

const OSC133_PREFIX_RE = /^((?:\x1b\]133;[A-Z]\x07)+)/;

function splitLeadingOsc133(line: string): [osc: string, rest: string] {
	const match = OSC133_PREFIX_RE.exec(line);
	if (!match) return ["", line];
	return [match[1], line.slice(match[1].length)];
}

/**
 * Computes horizontal layout metrics for rendering inner Markdown with a hanging prefix.
 */
export function computeLayout(
	width: number,
	leftPad: number,
	marker: string,
	gap: number,
	measureWidth: (str: string) => number,
): FormatLayout {
	const safeWidth = Math.max(1, Math.floor(width));
	const safeLeftPad = Math.max(0, Math.floor(leftPad));
	const safeGap = Math.max(0, Math.floor(gap));
	const markerWidth = marker.length > 0 ? Math.max(0, measureWidth(marker)) : 0;
	const prefixWidth = markerWidth > 0 ? markerWidth + safeGap : 0;
	// Reserve matching right margin only when there is enough room for content.
	const rightPad = safeWidth > safeLeftPad * 2 + prefixWidth ? safeLeftPad : 0;
	const innerWidth = Math.max(1, safeWidth - safeLeftPad - prefixWidth - rightPad);
	return {
		leftPad: safeLeftPad,
		rightPad,
		markerWidth,
		prefixWidth,
		innerWidth,
	};
}

function finalizeLine(
	osc: string,
	body: string,
	width: number,
	measureWidth: (str: string) => number,
	applyBackground?: (line: string, width: number) => string,
): string {
	if (applyBackground) {
		return osc + applyBackground(body, width);
	}
	const padNeeded = Math.max(0, width - measureWidth(body));
	return osc + body + " ".repeat(padNeeded);
}

/**
 * Pure function that decorates rendered Markdown lines with a left margin,
 * first-line marker, and multi-line hanging continuation guide (`│` / `╰`).
 *
 * Preserves top/bottom vertical padding rows (required by `pi-open-tui` `[Copy]`)
 * and any leading OSC 133 terminal prompt zone markers.
 */
export function decorateUserMessageLines(lines: readonly string[], options: DecorateOptions): string[] {
	if (lines.length === 0) return [];

	const safeWidth = Math.max(1, Math.floor(options.width));
	const paddingY = Math.max(0, Math.floor(options.paddingY ?? 1));
	const { measureWidth, styleMarker, styleContinuation, applyBackground } = options;
	const layout = computeLayout(safeWidth, options.leftPad, options.marker, options.gap, measureWidth);

	const hasVerticalPadding = paddingY > 0 && lines.length >= paddingY * 2 + 1;
	const topPadCount = hasVerticalPadding ? paddingY : 0;
	const bottomPadCount = hasVerticalPadding ? paddingY : 0;
	const contentStart = topPadCount;
	const contentEnd = lines.length - bottomPadCount;
	const contentCount = contentEnd - contentStart;

	const leftMargin = " ".repeat(layout.leftPad);
	const gapStr = " ".repeat(Math.max(0, Math.floor(options.gap)));
	const styledMarker = layout.markerWidth > 0 ? (styleMarker ? styleMarker(options.marker) : options.marker) : "";

	// Continuation glyphs (`│`, `╰`) are 1 column wide; pad to match wide markers (e.g. 2-col emoji).
	const railAlign = " ".repeat(Math.max(0, layout.markerWidth - 1));
	const middleRail =
		layout.markerWidth === 0
			? ""
			: options.continuation === "none"
				? " ".repeat(layout.markerWidth) + gapStr
				: (styleContinuation ? styleContinuation("│") : "│") + railAlign + gapStr;
	const lastRail =
		layout.markerWidth === 0
			? ""
			: options.continuation === "none"
				? " ".repeat(layout.markerWidth) + gapStr
				: options.continuation === "bar"
					? (styleContinuation ? styleContinuation("│") : "│") + railAlign + gapStr
					: (styleContinuation ? styleContinuation("╰") : "╰") + railAlign + gapStr;
	const firstPrefix = layout.markerWidth > 0 ? styledMarker + gapStr : "";

	const blankRow = " ".repeat(safeWidth);
	const result: string[] = new Array(lines.length);

	for (let i = 0; i < lines.length; i++) {
		const [osc, raw] = splitLeadingOsc133(lines[i]!);
		if (i < contentStart || i >= contentEnd) {
			result[i] = finalizeLine(osc, blankRow, safeWidth, measureWidth, applyBackground);
			continue;
		}

		const contentIndex = i - contentStart;
		let prefix: string;
		if (contentIndex === 0) {
			prefix = firstPrefix;
		} else if (contentIndex === contentCount - 1) {
			prefix = lastRail;
		} else {
			prefix = middleRail;
		}

		const trimmedRight = raw.trimEnd();
		const decorated = leftMargin + prefix + trimmedRight;
		result[i] = finalizeLine(osc, decorated, safeWidth, measureWidth, applyBackground);
	}

	return result;
}
