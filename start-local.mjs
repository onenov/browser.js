import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";

const root = fileURLToPath(new URL(".", import.meta.url));
const uiOrigin = "http://localhost:6767";
const sandboxHost = /^[a-z0-9]+\.localhost:5233$/;
const mime = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript",
	".mjs": "text/javascript",
	".css": "text/css",
	".wasm": "application/wasm",
	".png": "image/png",
	".svg": "image/svg+xml",
	".json": "application/json",
	".woff2": "font/woff2",
};

function staticSite(directory, acceptHost) {
	const base = resolve(root, directory);
	return createServer(async (req, res) => {
		if (
			!acceptHost(req.headers.host) ||
			!["GET", "HEAD"].includes(req.method)
		) {
			res.writeHead(403).end();
			return;
		}
		try {
			const pathname = decodeURIComponent(new URL(req.url, uiOrigin).pathname);
			const path = resolve(
				base,
				"." + (pathname === "/" ? "/index.html" : pathname)
			);
			if (!path.startsWith(base + sep) || !(await stat(path)).isFile()) {
				res.writeHead(404).end();
				return;
			}
			res.writeHead(200, {
				"Content-Type": mime[extname(path)] || "application/octet-stream",
			});
			if (req.method === "HEAD") res.end();
			else
				createReadStream(path)
					.on("error", () => res.destroy())
					.pipe(res);
		} catch {
			res.writeHead(404).end();
		}
	});
}

await stat(resolve(root, "packages/chrome/dist/index.html"));
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;
const relay = createServer((_req, res) => res.writeHead(426).end());
relay.on("upgrade", (req, socket, head) => {
	const origin = req.headers.origin || "";
	if (
		req.headers.host !== "127.0.0.1:6768" ||
		(origin !== uiOrigin &&
			!/^http:\/\/[a-z0-9]+\.localhost:5233$/.test(origin))
	) {
		socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
		return;
	}
	console.log("Wisp connection from", origin);
	wisp.routeRequest(req, socket, head);
});
const ui = staticSite(
	"packages/chrome/dist",
	(host) => host === "localhost:6767"
);
const sandbox = staticSite("packages/sandbox", (host) =>
	sandboxHost.test(host)
);
for (const [server, port] of [
	[relay, 6768],
	[sandbox, 5233],
	[ui, 6767],
]) {
	server.on("error", (error) => {
		console.error(error.message);
		process.exit(1);
	});
	server.listen(port, "127.0.0.1");
}
console.log(uiOrigin);
