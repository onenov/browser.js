import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { WebSocketServer, WebSocket } from "ws";
import { z } from "zod";

const port = Number(process.env.PORT || 6769);
const ui = new URL(process.env.BROWSERJS_ORIGIN || "http://localhost:6767");
const endpoint = new URL(
	process.env.MCP_PUBLIC_URL || "http://localhost:" + port + "/mcp"
);
for (const address of [ui, endpoint]) {
	if (
		address.protocol !== "https:" &&
		!(
			address.protocol === "http:" &&
			["localhost", "127.0.0.1", "[::1]"].includes(address.hostname)
		)
	) {
		throw new Error("Use HTTPS for public origins.");
	}
}
if (
	endpoint.pathname !== "/mcp" ||
	endpoint.search ||
	endpoint.hash ||
	endpoint.username ||
	endpoint.password
)
	throw new Error("MCP_PUBLIC_URL must end in /mcp.");
const windows = new Map();
const sockets = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });
sockets.on("connection", (socket) => {
	const token = randomBytes(32).toString("base64url");
	const pending = new Map();
	const call = (name, args) =>
		new Promise((resolve, reject) => {
			if (pending.size >= 16 || socket.readyState !== WebSocket.OPEN) {
				reject(new Error("Browser window is busy or disconnected."));
				return;
			}
			const id = randomUUID();
			const timer = setTimeout(
				() =>
					finish({
						error:
							"Browser window did not reply. Check its state before retrying.",
					}),
				12000
			);
			function finish(reply) {
				clearTimeout(timer);
				pending.delete(id);
				if (typeof reply.error === "string") reject(new Error(reply.error));
				else if (reply.result !== undefined) resolve(reply.result);
				else reject(new Error("Invalid response from the paired window."));
			}
			pending.set(id, finish);
			socket.send(JSON.stringify({ id, name, args }));
		});
	windows.set(token, call);
	socket.send(JSON.stringify({ token }));
	socket.on("message", (buffer) => {
		try {
			const reply = JSON.parse(buffer);
			pending.get(reply.id)?.(reply);
		} catch {
			socket.close(1007, "Invalid reply");
		}
	});
	socket.on("error", () => socket.terminate());
	socket.on("close", () => {
		windows.delete(token);
		for (const finish of pending.values())
			finish({ error: "Browser window disconnected." });
	});
	// A lost connection must release its credential and outstanding calls.
	let alive = true;
	socket.on("pong", () => {
		alive = true;
	});
	const heartbeat = setInterval(() => {
		if (!alive) return socket.terminate();
		alive = false;
		socket.ping();
	}, 30000);
	socket.once("close", () => clearInterval(heartbeat));
});

const tab = { tabId: z.string().min(1).max(128) };
const url = z
	.string()
	.max(8192)
	.url()
	.refine((s) => {
		const u = new URL(s);
		return (
			["http:", "https:"].includes(u.protocol) && !u.username && !u.password
		);
	}, "Use an HTTP(S) URL without credentials.");
const ref = { ...tab, ref: z.string().uuid() };
const tools = [
	["tabs_list", "List the tabs of this paired Browser.js window.", {}],
	["tabs_search", "Find tabs by title or URL.", { query: z.string().max(512) }],
	[
		"tab_open",
		"Open a tab. Omit the URL for a new tab. Defaults to background.",
		{ url: url.optional(), select: z.boolean().default(false) },
	],
	["tab_show", "Select a tab in the paired window.", tab],
	["tab_close", "Close an unpinned tab.", tab],
	["page_navigate", "Navigate a tab to an HTTP(S) URL.", { ...tab, url }],
	[
		"page_history",
		"Go back, forward, or reload.",
		{ ...tab, action: z.enum(["back", "forward", "reload"]) },
	],
	[
		"page_read",
		"Read the visible text of the new tab page or an opted-in document.",
		tab,
	],
	[
		"page_snapshot",
		"List visible controls with refs for the current document.",
		tab,
	],
	["page_click", "Click a control identified by its snapshot ref.", ref],
	[
		"page_fill",
		"Replace the text of a field identified by its snapshot ref.",
		{ ...ref, text: z.string().max(8192) },
	],
];

const http = createServer(async (req, res) => {
	const fail = (status, message) =>
		res
			.writeHead(status, {
				"Content-Type": "text/plain",
				"Cache-Control": "no-store",
			})
			.end(message);
	if (
		req.headers.host !== endpoint.host ||
		(req.headers.origin && req.headers.origin !== ui.origin)
	)
		return fail(403, "Forbidden");
	if (req.url !== "/mcp") return fail(404, "Not found");
	const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
		req.headers.authorization || ""
	);
	const call = match && windows.get(match[1]);
	if (!call) {
		res.setHeader("WWW-Authenticate", 'Bearer realm="Browser.js"');
		return fail(
			401,
			"Pair a Browser.js window in Settings and use its bearer token."
		);
	}
	if (req.method !== "POST") {
		res.setHeader("Allow", "POST");
		return fail(405, "Use MCP Streamable HTTP POST.");
	}
	const mcp = new McpServer({ name: "browserjs", version: "0.1.0" });
	const transport = new StreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});
	res.once("close", () => void mcp.close());
	try {
		for (const [name, description, inputSchema] of tools)
			mcp.registerTool(name, { description, inputSchema }, async (args) => {
				const result = await call(name, args);
				return { content: [{ type: "text", text: JSON.stringify(result) }] };
			});
		await mcp.connect(transport);
		await transport.handleRequest(req, res);
	} catch {
		if (!res.headersSent) fail(500, "MCP request failed");
		else res.end();
	}
});
http.on("upgrade", (req, socket, head) => {
	if (
		req.url !== "/mcp/browser" ||
		req.headers.host !== endpoint.host ||
		req.headers.origin !== ui.origin ||
		sockets.clients.size >= 128
	) {
		socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
		return;
	}
	sockets.handleUpgrade(req, socket, head, (ws) =>
		sockets.emit("connection", ws)
	);
});
http.listen(port, "127.0.0.1", () =>
	console.log("Browser.js MCP " + endpoint.href)
);
