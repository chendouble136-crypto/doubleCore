const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StreamableHTTPClientTransport } = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
const { listen: listenWeb } = require("../../ai/mcp/web-server");

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

module.exports = (app) => {
  class McpService {
    constructor() {
      this.pending = null;
      this.connected = false;
      this.webListening = false;
    }

    // 本机 web 工具由本进程监听 HTTP。地址已被占用时视为已经在跑。
    async ensureLocalWeb(server) {
      if (server.name !== "web" || this.webListening) return;
      const url = new URL(server.url);
      if (!LOOPBACK.has(url.hostname)) return;
      const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
      const host = url.hostname === "localhost" ? "localhost" : "127.0.0.1";
      try {
        await listenWeb(port, host);
      } catch (error) {
        if (error.code !== "EADDRINUSE") throw error;
      }
      this.webListening = true;
    }

    // 把 MCP 工具挂到 app.tools。同名工具只连接一次，失败时下次请求再试。
    async ensureTools() {
      const servers = app.config.ai?.mcp?.servers || [];
      if (!servers.length || this.connected) return;
      if (!this.pending) {
        this.pending = this.connectAll(servers).then(
          () => {
            this.connected = true;
          },
          (error) => {
            this.pending = null;
            throw error;
          },
        );
      }
      await this.pending;
    }

    async connectAll(servers) {
      for (const server of servers) {
        if (!server.url) {
          throw new Error(`未配置 MCP 地址: ${server.name || ""}`);
        }
        await this.ensureLocalWeb(server);
        const transport = new StreamableHTTPClientTransport(new URL(server.url));
        const client = new Client({
          name: "doublecore",
          version: "1.0.0",
        });
        await client.connect(transport);
        const listed = await client.listTools();
        for (const tool of listed.tools || []) {
          app.tools[tool.name] = {
            name: tool.name,
            description: tool.description || tool.name,
            inputSchema: tool.inputSchema || {
              type: "object",
              properties: {},
            },
            source: `mcp:${server.name || "mcp"}`,
            execute: async (args) => {
              const result = await client.callTool({
                name: tool.name,
                arguments: args || {},
              });
              const text = (result.content || [])
                .filter((item) => item.type === "text")
                .map((item) => item.text)
                .join("\n");
              if (result.isError) {
                throw new Error(text || "MCP 工具失败");
              }
              return text;
            },
          };
        }
      }
    }
  }

  return McpService;
};
