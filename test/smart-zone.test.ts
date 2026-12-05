import assert from "node:assert/strict";
import test from "node:test";
import type {
	ExtensionAPI,
	ExtensionContext
} from "@earendil-works/pi-coding-agent";
import smartZoneExtension from "../extensions/smart-zone.ts";

type Handler = (event: unknown, ctx: ExtensionContext) => unknown;

const REFRESH_EVENTS = [
	"session_start",
	"turn_end",
	"model_select",
	"session_compact",
	"session_tree"
];

function createExtension() {
	const handlers = new Map<string, Handler>();
	smartZoneExtension({
		on(event: string, handler: Handler) {
			handlers.set(event, handler);
		}
	} as unknown as ExtensionAPI);
	return {
		fire(event: string, ctx: ExtensionContext) {
			const handler = handlers.get(event);
			assert.ok(handler, `no handler registered for ${event}`);
			return handler({}, ctx);
		},
		events: [...handlers.keys()]
	};
}

type Widget = { key: string; content?: string[]; options?: unknown };

function createContext(initialTokens: number | null | undefined, hasUI = true) {
	let tokens = initialTokens;
	let contextWindow: number | null | undefined = 200_000;
	let widget: Widget | undefined;
	const context = {
		hasUI,
		ui: {
			setWidget(key: string, content?: string[], options?: unknown) {
				widget = { key, content, options };
			}
		},
		getContextUsage: () =>
			tokens === undefined
				? undefined
				: { tokens, contextWindow, percent: null }
	} as unknown as ExtensionContext;
	return {
		context,
		getWidget: () => widget,
		setTokens(next: number | null | undefined) {
			tokens = next;
		},
		setContextWindow(next: number | null | undefined) {
			contextWindow = next;
		}
	};
}

test("widget classifies token counts at each threshold boundary", async () => {
	const extension = createExtension();
	const cases: [number | null | undefined, string][] = [
		[0, "SMART ZONE · 0 tokens"],
		[124_999, "SMART ZONE · 124,999 tokens"],
		[125_000, "FOCUS DRIFT · 125,000 tokens"],
		[150_000, "FOCUS DRIFT · 150,000 tokens"],
		[150_001, "REFOCUS · 150,001 tokens — /compact or /new"],
		[null, "CONTEXT USAGE PENDING"],
		[undefined, "CONTEXT USAGE PENDING"]
	];
	for (const [tokens, expected] of cases) {
		const { context, getWidget } = createContext(tokens);
		await extension.fire("turn_end", context);
		assert.equal(getWidget()?.content?.[0], expected);
	}
});

test("invalid token estimates are shown as pending", async () => {
	const extension = createExtension();
	for (const tokens of [
		-1,
		Number.NaN,
		Number.POSITIVE_INFINITY,
		Number.NEGATIVE_INFINITY
	]) {
		const { context, getWidget } = createContext(tokens);
		await extension.fire("turn_end", context);
		assert.equal(getWidget()?.content?.[0], "CONTEXT USAGE PENDING");
	}
});

test("unknown or invalid context windows show an unknown limit", async () => {
	const extension = createExtension();
	for (const window of [
		undefined,
		null,
		0,
		-1,
		Number.NaN,
		Number.POSITIVE_INFINITY
	]) {
		const { context, getWidget, setContextWindow } = createContext(123);
		setContextWindow(window);
		await extension.fire("turn_end", context);
		assert.equal(
			getWidget()?.content?.[0],
			"CONTEXT LIMIT UNKNOWN · 123 tokens"
		);
	}
});

test("small context windows show capacity and suggest refocusing at half full", async () => {
	const extension = createExtension();
	const { context, getWidget, setContextWindow } = createContext(30_000);
	setContextWindow(40_960);

	await extension.fire("turn_end", context);

	assert.equal(
		getWidget()?.content?.[0],
		"CONTEXT CAPACITY (estimate) · 30,000 / 40,960 tokens (73%) — consider /compact or /new"
	);
});

test("capacity and model-window boundaries match the original widget", async () => {
	const extension = createExtension();
	const cases: [number, number, string][] = [
		[
			20_479,
			40_960,
			"CONTEXT CAPACITY (estimate) · 20,479 / 40,960 tokens (49%)"
		],
		[
			20_480,
			40_960,
			"CONTEXT CAPACITY (estimate) · 20,480 / 40,960 tokens (50%) — consider /compact or /new"
		],
		[
			100_000,
			199_999,
			"CONTEXT CAPACITY (estimate) · 100,000 / 199,999 tokens (50%) — consider /compact or /new"
		],
		[100_000, 200_000, "SMART ZONE · 100,000 tokens"],
		[30_000, 1_000_000, "SMART ZONE · 30,000 tokens"]
	];
	for (const [tokens, window, expected] of cases) {
		const { context, getWidget, setContextWindow } = createContext(tokens);
		setContextWindow(window);
		await extension.fire("turn_end", context);
		assert.equal(getWidget()?.content?.[0], expected);
	}
});

test("model changes refresh the display for the new context window", async () => {
	const extension = createExtension();
	const { context, getWidget, setContextWindow } = createContext(30_000);
	await extension.fire("session_start", context);
	assert.equal(getWidget()?.content?.[0], "SMART ZONE · 30,000 tokens");
	setContextWindow(40_960);
	await extension.fire("model_select", context);
	assert.equal(
		getWidget()?.content?.[0],
		"CONTEXT CAPACITY (estimate) · 30,000 / 40,960 tokens (73%) — consider /compact or /new"
	);
});

test("registers a refresh handler for every event that can change usage, plus shutdown", () => {
	const { events } = createExtension();
	assert.deepEqual(
		events.toSorted(),
		[...REFRESH_EVENTS, "session_shutdown"].sort()
	);
});

test("shows the widget above the editor", async () => {
	const extension = createExtension();
	const { context, getWidget } = createContext(124_999);

	await extension.fire("turn_end", context);

	assert.deepEqual(getWidget(), {
		key: "smart-zone",
		content: ["SMART ZONE · 124,999 tokens"],
		options: { placement: "aboveEditor" }
	});
});

test("shows pending instead of a stale count after compaction", async () => {
	const extension = createExtension();
	const { context, getWidget, setTokens } = createContext(160_000);

	await extension.fire("turn_end", context);
	assert.match(getWidget()?.content?.[0] ?? "", /^REFOCUS/);

	setTokens(null);
	await extension.fire("session_compact", context);

	assert.deepEqual(getWidget()?.content, ["CONTEXT USAGE PENDING"]);
});

test("refreshes on every usage-changing event", async () => {
	const extension = createExtension();
	for (const event of REFRESH_EVENTS) {
		const { context, getWidget } = createContext(130_000);
		await extension.fire(event, context);
		assert.match(getWidget()?.content?.[0] ?? "", /^FOCUS DRIFT/, event);
	}
});

test("clears the widget on shutdown", async () => {
	const extension = createExtension();
	const { context, getWidget } = createContext(100_000);

	await extension.fire("session_start", context);
	await extension.fire("session_shutdown", context);

	assert.deepEqual(getWidget(), {
		key: "smart-zone",
		content: undefined,
		options: undefined
	});
});

test("does nothing without an interactive UI", async () => {
	const extension = createExtension();
	const { context, getWidget } = createContext(160_000, false);

	await extension.fire("turn_end", context);
	await extension.fire("session_shutdown", context);

	assert.equal(getWidget(), undefined);
});
