import { createState } from "dreamland/core";
import { tabsService } from "./index";
import { isIsolated } from "./proxy";
import type { Tab } from "./Tab/Tab";
import {
	documentAction,
	type DocumentRequest,
} from "../../inject/src/mcp-document";

export const canPair =
	isIsolated && window === window.top && window.isSecureContext;
export const endpoint =
	location.origin === "http://localhost:6767"
		? "http://localhost:6769/mcp"
		: location.origin + "/mcp";
type Status = "off" | "connecting" | "connected" | "disconnected";
export const pairing = createState({
	status: "off" as Status,
	copied: false,
	copyFailed: false,
});
let socket: WebSocket | undefined;
let credential = "";

function update(next: Status) {
	pairing.status = next;
	pairing.copied = false;
	pairing.copyFailed = false;
}
export async function copyCredential() {
	if (!credential) throw new Error("Disconnected");
	try {
		await navigator.clipboard.writeText(credential);
		pairing.copied = true;
		pairing.copyFailed = false;
	} catch {
		pairing.copyFailed = true;
	}
}
export function disconnect() {
	const previous = socket;
	socket = undefined;
	credential = "";
	update("off");
	previous?.close();
}
export function connect() {
	if (socket || !canPair) return;
	const address = new URL(endpoint + "/browser");
	address.protocol = address.protocol === "https:" ? "wss:" : "ws:";
	const ws = new WebSocket(address);
	socket = ws;
	update("connecting");
	ws.onmessage = async (event) => {
		if (socket !== ws) return;
		const message = JSON.parse(event.data);
		if (message.token) {
			credential = message.token;
			update("connected");
			return;
		}
		let reply;
		try {
			reply = { result: await run(message.name, message.args) };
		} catch (error) {
			reply = { error: error instanceof Error ? error.message : String(error) };
		}
		if (socket === ws && ws.readyState === WebSocket.OPEN)
			ws.send(JSON.stringify({ id: message.id, ...reply }));
	};
	ws.onclose = () => {
		if (socket !== ws) return;
		socket = undefined;
		credential = "";
		update("disconnected");
	};
}
window.addEventListener("pagehide", disconnect);

function describe(tab: Tab) {
	return {
		tabId: tab.id,
		title: tab.title,
		url: tab.url.href,
		selected: tab === tabsService.activetab,
		pinned: tab.pinned,
	};
}

function guestAction(tab: Tab, request: DocumentRequest) {
	const frame = tab.frame.frame;
	const target = frame.contentWindow;
	if (!target || !tab.frame.controller || tab.history.justTriggeredNavigation)
		throw new Error("Page is loading. Retry when the document is ready.");
	const origin = tab.frame.controller.prefix.origin;
	return new Promise((resolve, reject) => {
		const channel = new MessageChannel();
		const finish = () => {
			clearTimeout(timer);
			channel.port1.close();
		};
		const timer = setTimeout(() => {
			finish();
			reject(new Error("Document is unavailable for page tools."));
		}, 4000);
		channel.port1.onmessage = (event) => {
			finish();
			if (event.data.error) reject(new Error(event.data.error));
			else if (Object.hasOwn(event.data, "result")) resolve(event.data.result);
			else reject(new Error("Unexpected document response."));
		};
		target.postMessage({ type: "browserjs:mcp-document", request }, origin, [
			channel.port2,
		]);
	});
}

type Args = DocumentRequest["args"] & {
	tabId?: string;
	query?: string;
	url?: string;
	select?: boolean;
	action?: string;
};
async function run(name: string, args: Args) {
	if (name === "tabs_list" || name === "tabs_search") {
		const query = (args.query || "").toLowerCase();
		return tabsService.tabs
			.map(describe)
			.filter((t) => (t.title + " " + t.url).toLowerCase().includes(query));
	}
	const url = args.url ? new URL(args.url) : undefined;
	if (
		url &&
		(!["http:", "https:"].includes(url.protocol) ||
			url.username ||
			url.password)
	)
		throw new Error("Only HTTP(S) URLs without credentials are supported.");
	if (name === "tab_open")
		return describe(tabsService.newTab(url, false, args.select === true));
	const tab = tabsService.tabs.find((t) => t.id === args.tabId);
	if (!tab) throw new Error("Unknown tab in this window.");
	switch (name) {
		case "tab_show":
			tabsService.activetab = tab;
			break;
		case "tab_close":
			if (tab.pinned) throw new Error("Unpin the tab before closing it.");
			tabsService.destroyTab(tab);
			return { closed: tab.id };
		case "page_navigate":
			if (!url) throw new Error("URL required.");
			tab.pushNavigate(url);
			break;
		case "page_history":
			if (args.action === "back" && tab.canGoBack) tab.back();
			else if (args.action === "forward" && tab.canGoForward) tab.forward();
			else if (args.action === "reload") tab._directnavigate(tab.url);
			else throw new Error("No history entry in that direction.");
			break;
		case "page_read":
		case "page_snapshot":
		case "page_click":
		case "page_fill": {
			const request = { name, args } as DocumentRequest;
			if (tab.url.protocol === "puter:") {
				if (tab.url.host !== "newtab" || !tab.internalpage)
					throw new Error("Page tools are unavailable for this internal page.");
				return documentAction(tab.internalpage, request);
			}
			return guestAction(tab, request);
		}
		default:
			throw new Error("Unknown tool.");
	}
	return describe(tab);
}
