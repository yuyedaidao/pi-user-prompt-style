import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type ContinuationStyle = "tree" | "bar" | "none";
export type BackgroundMode = "none" | "theme";

export interface UserPromptStyleConfig {
	enabled: boolean;
	marker: string;
	markerColor: string;
	continuation: ContinuationStyle;
	continuationColor: string;
	background: BackgroundMode;
	gap: number;
	paddingX?: number;
}

export const DEFAULT_CONFIG: Readonly<UserPromptStyleConfig> = Object.freeze({
	enabled: true,
	marker: "💬",
	markerColor: "none",
	continuation: "tree",
	continuationColor: "borderMuted",
	background: "none",
	gap: 1,
});

const VALID_CONTINUATIONS = new Set<ContinuationStyle>(["tree", "bar", "none"]);
const VALID_BACKGROUNDS = new Set<BackgroundMode>(["none", "theme"]);
const MAX_GAP = 8;
const MAX_PADDING_X = 8;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampNonNegativeInt(value: unknown, max: number): number | undefined {
	if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
	const rounded = Math.floor(value);
	if (rounded < 0) return undefined;
	return Math.min(rounded, max);
}

/**
 * Pure validation & normalization of untrusted user config input.
 * Invalid fields fall back to `base` (defaulting to DEFAULT_CONFIG) so a typo never breaks TUI rendering.
 */
export function normalizeConfig(
	raw: unknown,
	base: Readonly<UserPromptStyleConfig> = DEFAULT_CONFIG,
): UserPromptStyleConfig {
	const result: UserPromptStyleConfig = { ...base };
	if (!isRecord(raw)) return result;

	if (typeof raw.enabled === "boolean") {
		result.enabled = raw.enabled;
	}
	if (typeof raw.marker === "string") {
		// Strip line breaks so a custom marker can never alter TUI line counts.
		result.marker = raw.marker.replace(/[\r\n]/g, "");
	}
	if (typeof raw.markerColor === "string" && raw.markerColor.trim() !== "") {
		result.markerColor = raw.markerColor.trim();
	}
	if (typeof raw.continuation === "string" && VALID_CONTINUATIONS.has(raw.continuation as ContinuationStyle)) {
		result.continuation = raw.continuation as ContinuationStyle;
	}
	if (typeof raw.continuationColor === "string" && raw.continuationColor.trim() !== "") {
		result.continuationColor = raw.continuationColor.trim();
	}
	if (typeof raw.background === "string" && VALID_BACKGROUNDS.has(raw.background as BackgroundMode)) {
		result.background = raw.background as BackgroundMode;
	}

	const gap = clampNonNegativeInt(raw.gap, MAX_GAP);
	if (gap !== undefined) {
		result.gap = gap;
	}

	if (raw.paddingX === null) {
		delete result.paddingX;
	} else {
		const paddingX = clampNonNegativeInt(raw.paddingX, MAX_PADDING_X);
		if (paddingX !== undefined) {
			result.paddingX = paddingX;
		}
	}

	return result;
}

function readJsonFile(filePath: string, warn: (msg: string) => void): unknown {
	if (!existsSync(filePath)) return undefined;
	try {
		return JSON.parse(readFileSync(filePath, "utf-8"));
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		warn(`[pi-user-prompt-style] Invalid JSON in ${filePath}: ${reason}`);
		return undefined;
	}
}

export function resolveAgentDir(): string {
	return process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
}

/**
 * Loads user-global `~/.pi/agent/user-prompt-style.json` and overlays project `.pi/user-prompt-style.json`.
 */
export function loadConfig(
	cwd?: string,
	agentDir: string = resolveAgentDir(),
	warn: (msg: string) => void = (msg) => console.warn(msg),
): UserPromptStyleConfig {
	const globalRaw = readJsonFile(join(agentDir, "user-prompt-style.json"), warn);
	let merged = normalizeConfig(globalRaw, DEFAULT_CONFIG);

	if (cwd) {
		const projectRaw = readJsonFile(join(cwd, ".pi", "user-prompt-style.json"), warn);
		if (projectRaw !== undefined) {
			merged = normalizeConfig(projectRaw, merged);
		}
	}

	return merged;
}
