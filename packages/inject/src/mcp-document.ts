export type DocumentRequest = {
	name: "page_read" | "page_snapshot" | "page_click" | "page_fill";
	args: { ref?: string; text?: string };
};

const refs = new WeakMap<HTMLElement, Map<string, HTMLElement>>();
const selector =
	"a[href],button,input:not([type=hidden]),textarea,select,[role=button],[role=link],[contenteditable=true]";

function visible(element: HTMLElement) {
	return (
		!element.closest("[hidden],[inert],[aria-hidden=true]") &&
		element.getClientRects().length > 0 &&
		getComputedStyle(element).visibility === "visible"
	);
}

export function documentAction(
	root: HTMLElement,
	{ name, args }: DocumentRequest
) {
	if (name === "page_read") return { text: root.innerText.slice(0, 32000) };
	if (name === "page_snapshot") {
		const elements = new Map<string, HTMLElement>();
		refs.set(root, elements);
		const controls = [];
		for (const element of root.querySelectorAll<HTMLElement>(selector)) {
			if (!visible(element)) continue;
			const ref = crypto.randomUUID();
			elements.set(ref, element);
			const label =
				element.getAttribute("aria-label") ||
				element.innerText ||
				element.getAttribute("placeholder") ||
				element.getAttribute("title") ||
				"";
			controls.push({
				ref,
				role: element.getAttribute("role") || element.localName,
				label: label.trim().slice(0, 200),
			});
			if (controls.length === 150) break;
		}
		return { controls };
	}
	const element = refs.get(root)?.get(args.ref || "");
	if (!element || !root.contains(element) || !visible(element))
		throw new Error("Control changed. Take a fresh page_snapshot.");
	if (element.matches(":disabled,[aria-disabled=true]"))
		throw new Error("Control is disabled.");
	if (name === "page_click") {
		element.click();
	} else if (name === "page_fill" && typeof args.text === "string") {
		if (
			!(
				element instanceof HTMLTextAreaElement ||
				(element instanceof HTMLInputElement &&
					["text", "search", "url", "email", "tel"].includes(element.type))
			) ||
			element.readOnly
		)
			throw new Error("Choose an editable text field.");
		element.value = args.text;
		element.dispatchEvent(new Event("input", { bubbles: true }));
		element.dispatchEvent(new Event("change", { bubbles: true }));
	} else throw new Error("Unknown document action.");
	return { done: true };
}

// The guest opts in on its own document. Only the outer Browser.js window may call it.
export function listenForDocumentActions(shell: Window) {
	if (window.parent !== shell || window === shell) return;
	const send = MessagePort.prototype.postMessage;
	window.addEventListener("message", (event) => {
		if (
			event.source !== shell ||
			event.data?.type !== "browserjs:mcp-document" ||
			event.ports.length !== 1
		)
			return;
		const port = event.ports[0];
		try {
			if (
				document.documentElement.getAttribute("data-browserjs-mcp") !== "allow"
			)
				throw new Error(
					'This website has not enabled page tools (data-browserjs-mcp="allow").'
				);
			send.call(port, {
				result: documentAction(document.body, event.data.request),
			});
		} catch (error) {
			send.call(port, { error: String(error) });
		} finally {
			port.close();
		}
	});
}
