import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { WebSocket } from "ws";

test(
	"window tokens isolate tool calls and expire on disconnect",
	{ timeout: 15000 },
	async (t) => {
		const reservation = createServer().listen(0, "127.0.0.1");
		await once(reservation, "listening");
		const { port } = reservation.address();
		await new Promise((resolve) => reservation.close(resolve));
		const origin = "https://browser.example.test";
		const url = new URL("http://127.0.0.1:" + port + "/mcp");
		const child = spawn(process.execPath, ["server.mjs"], {
			cwd: import.meta.dirname,
			env: {
				...process.env,
				PORT: String(port),
				BROWSERJS_ORIGIN: origin,
				MCP_PUBLIC_URL: url.href,
			},
			stdio: ["ignore", "pipe", "inherit"],
		});
		t.after(() => child.kill());
		await once(child.stdout, "data");
		const wsUrl = url.href.replace("http:", "ws:") + "/browser";
		const foreign = new WebSocket(wsUrl, {
			origin: "https://unrelated.example",
		});
		const [denied] = await once(foreign, "error");
		assert.match(denied.message, /403/);
		assert.equal((await fetch(url)).status, 401);

		async function pair(label) {
			const socket = new WebSocket(wsUrl, { origin });
			t.after(() => socket.terminate());
			const [message] = await once(socket, "message");
			const { token } = JSON.parse(message);
			socket.on("message", (data) => {
				const { id } = JSON.parse(data);
				socket.send(JSON.stringify({ id, result: [{ title: label }] }));
			});
			const headers = { Authorization: "Bearer " + token };
			const client = new Client({ name: "test", version: "1" });
			await client.connect(
				new StreamableHTTPClientTransport(url, { requestInit: { headers } })
			);
			t.after(() => client.close());
			return { client, socket, headers };
		}
		const a = await pair("A");
		const b = await pair("B");
		assert.notEqual(a.headers.Authorization, b.headers.Authorization);
		const list = async (client) => {
			const response = await client.callTool({
				name: "tabs_list",
				arguments: {},
			});
			return JSON.parse(response.content[0].text)[0].title;
		};
		assert.equal(await list(a.client), "A");
		assert.equal(await list(b.client), "B");
		const invalid = await a.client.callTool({
			name: "page_navigate",
			arguments: { tabId: "one", url: "file:///tmp/test" },
		});
		assert.equal(invalid.isError, true);
		const closed = once(a.socket, "close");
		a.socket.close();
		await closed;
		assert.equal((await fetch(url, { headers: a.headers })).status, 401);
		assert.equal(await list(b.client), "B");
	}
);
