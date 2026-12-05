// Show Pi's active context usage above the editor, independent of footer extensions.
import type {
	ExtensionAPI,
	ExtensionContext
} from "@earendil-works/pi-coding-agent";

const WIDGET_KEY = "smart-zone";
const SMART_ZONE_LIMIT = 125_000;
const REFOCUS_LIMIT = 150_000;
const LARGE_CONTEXT_WINDOW = 200_000;

/** Describe the active context usage; `null` or `undefined` means Pi has no estimate. */
export function formatStatus(
	tokens: number | null | undefined,
	contextWindow?: number | null
): string {
	if (typeof tokens !== "number" || !Number.isFinite(tokens) || tokens < 0) {
		return "CONTEXT USAGE PENDING";
	}

	const count = `${tokens.toLocaleString("en-US")} tokens`;
	if (
		typeof contextWindow !== "number" ||
		!Number.isFinite(contextWindow) ||
		contextWindow <= 0
	) {
		return `CONTEXT LIMIT UNKNOWN · ${count}`;
	}
	if (contextWindow < LARGE_CONTEXT_WINDOW) {
		const capacity = `${tokens.toLocaleString("en-US")} / ${contextWindow.toLocaleString("en-US")} tokens (${Math.floor((tokens / contextWindow) * 100)}%)`;
		const warning =
			tokens >= contextWindow / 2 ? " — consider /compact or /new" : "";
		return `CONTEXT CAPACITY (estimate) · ${capacity}${warning}`;
	}
	if (tokens < SMART_ZONE_LIMIT) {
		return `SMART ZONE · ${count}`;
	}
	if (tokens <= REFOCUS_LIMIT) {
		return `FOCUS DRIFT · ${count}`;
	}
	return `REFOCUS · ${count} — /compact or /new`;
}

function updateWidget(ctx: ExtensionContext): void {
	if (!ctx.hasUI) {
		return;
	}
	const usage = ctx.getContextUsage();
	ctx.ui.setWidget(
		WIDGET_KEY,
		[formatStatus(usage?.tokens, usage?.contextWindow)],
		{
			placement: "aboveEditor"
		}
	);
}

export default function smartZone(pi: ExtensionAPI): void {
	// Each of these events can change Pi's active context usage.
	pi.on("session_start", (_event, ctx) => updateWidget(ctx));
	pi.on("turn_end", (_event, ctx) => updateWidget(ctx));
	pi.on("model_select", (_event, ctx) => updateWidget(ctx));
	pi.on("session_compact", (_event, ctx) => updateWidget(ctx));
	pi.on("session_tree", (_event, ctx) => updateWidget(ctx));
	pi.on("session_shutdown", (_event, ctx) => {
		if (ctx.hasUI) {
			ctx.ui.setWidget(WIDGET_KEY, undefined);
		}
	});
}
