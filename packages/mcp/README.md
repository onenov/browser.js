# Browser.js 远程 MCP

控制地址为 Browser.js 域名下的 `/mcp`。协议为 MCP Streamable HTTP。浏览器端主动建立 WebSocket，所有工具都在配对的 Browser.js 窗口执行。服务端运行 Node.js，无需安装 Chrome。每个窗口独立配对，可以有多个客户端共享一个窗口的令牌。

## 本地试用

本项目已构建的 UI 用 `node start-local.mjs` 启动。在项目根目录另行运行 `pnpm --filter @browserjs/mcp start`。如果是首次安装工作区依赖，先运行 `pnpm install --frozen-lockfile`。

1. 在 `http://localhost:6767/` 打开 Browser.js。已打开的旧版界面需要刷新。
2. 在 Browser.js 的「设置 → 常规 → MCP 远程控制」选择「配对此窗口」，复制访问令牌。
3. 在 MCP 客户端选择 Streamable HTTP，填入设置页显示的地址。本地为 `http://localhost:6769/mcp`。请求头为 `Authorization: Bearer <访问令牌>`。用 `tabs_list` 验证配对。
4. 选择「断开窗口连接」、关闭或刷新外层窗口，原令牌即失效。之后可重新配对。窗口令牌仅保存在内存里。

支持 JSON 配置和自定义请求头的客户端可使用以下条目，将占位符替换为实际站点及当前窗口的令牌：

```json
{
	"mcpServers": {
		"browserjs": {
			"type": "http",
			"url": "https://browser.example.com/mcp",
			"headers": { "Authorization": "Bearer <访问令牌>" }
		}
	}
}
```

## 远程部署

在已有 HTTPS Browser.js 站点旁运行 MCP 进程。例如站点为 `https://browser.example.com`，从项目根目录启动：

```sh
BROWSERJS_ORIGIN=https://browser.example.com \
MCP_PUBLIC_URL=https://browser.example.com/mcp \
PORT=6769 pnpm --filter @browserjs/mcp start
```

部署本次构建的前端。构建时沿用站点已有的生产 `VITE_ISOLATION_ORIGIN` 和 `VITE_WISP_URL`，使用独立的隔离域名。将以下规则加入同域 HTTPS 反向代理。以下是 Caddy 已有站点块中的两行：

```caddyfile
@browser_mcp path /mcp /mcp/browser
reverse_proxy @browser_mcp 127.0.0.1:6769
```

代理保留外部 Host、Authorization、Origin，并支持 WebSocket Upgrade。一个进程同时处理这两个路径。服务仅监听回环地址；多副本部署需要将同一窗口的浏览器连接和 MCP 请求路由到同一进程。公开地址为 `https://browser.example.com/mcp`。开启配对的窗口必须保持在线。有权持有该令牌的客户端共享对该窗口的控制权。

## 工具

| 工具                                | 用途                                                      |
| ----------------------------------- | --------------------------------------------------------- |
| `tabs_list`、`tabs_search`          | 列出、搜索当前窗口的内层标签                              |
| `tab_open`、`tab_show`、`tab_close` | 打开、选择、关闭标签。默认后台打开，可指定 `select: true` |
| `page_navigate`、`page_history`     | 访问 HTTP(S) 地址，后退、前进或刷新                       |
| `page_read`、`page_snapshot`        | 获取可见文本，列出控件及引用                              |
| `page_click`、`page_fill`           | 以最新快照里的引用点击控件或填写文本框                    |

标签操作适用于普通网页。内容操作支持内置新标签页，以及在原始 HTML 中声明 `<html data-browserjs-mcp="allow">` 的网站。自有网站可直接在模板上添加此属性。设置页和其他管理页面仅提供标签操作。每次获取快照都会更新引用，页面导航或节点移除后需重新获取。点击、填写通过 DOM 事件完成，要求真实用户手势的浏览器功能需要用户在页面操作。
