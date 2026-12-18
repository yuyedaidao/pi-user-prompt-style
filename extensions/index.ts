import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import { UserMessageComponent } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { loadConfig } from "./config.ts";
import { installUserPromptStyle, type PatchableProto, type ThemeLike, uninstallUserPromptStyle } from "./patch.ts";

export default function userPromptStyleExtension(pi: ExtensionAPI): void {
	let currentTheme: Theme | undefined;
	const getTheme = (): ThemeLike | undefined => currentTheme as unknown as ThemeLike | undefined;

	const proto = UserMessageComponent.prototype as unknown as PatchableProto;
	installUserPromptStyle(proto, loadConfig(), getTheme, visibleWidth);

	pi.on("session_start", (_event, ctx) => {
		currentTheme = ctx.ui?.theme;
		installUserPromptStyle(proto, loadConfig(ctx.cwd), getTheme, visibleWidth);
	});

	pi.on("session_shutdown", () => {
		uninstallUserPromptStyle(proto);
		currentTheme = undefined;
	});
}
