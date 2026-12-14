const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { createMcpExpressApp } = require("@modelcontextprotocol/sdk/server/express.js");
const { z } = require("zod");
const cheerio = require("cheerio");

const MAX_BYTES = 500000;
const MAX_CHARS = 6000;
const TIMEOUT_MS = 15000;

function isPrivateHost(hostname) {
  const host = String(hostname || "")
    .replace(/^\[|\]$/g, "")
    .toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "0.0.0.0" ||
    host === "::1"
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) {
    return host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd");
  }
  const parts = ipv4.slice(1).map(Number);
  const [a, b] = parts;
  if (parts.some((part) => part > 255)) return true;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function assertPublicUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch (error) {
    throw new Error("网页地址不合法");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("只允许 http 或 https");
  }
  if (isPrivateHost(url.hostname)) {
    throw new Error("不允许访问内网地址");
  }
  return url;
}

function describeFetchError(error) {
  const cause = error.cause && (error.cause.code || error.cause.message);
  if (error.name === "TimeoutError") return "网页请求超时";
  return cause ? `网页请求失败: ${cause}` : error.message || "网页请求失败";
}

async function readPage(raw, headers) {
  let current = assertPublicUrl(raw);
  for (let hop = 0; hop < 5; hop += 1) {
    let response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: headers || {
          "User-Agent": "doubleCore-web/1.0",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        },
      });
    } catch (error) {
      throw new Error(describeFetchError(error));
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("网页重定向缺少地址");
      current = assertPublicUrl(new URL(location, current).href);
      continue;
    }
    if (!response.ok) {
      throw new Error(`网页请求失败: HTTP ${response.status}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer()).subarray(0, MAX_BYTES);
    return {
      url: current.href,
      type: response.headers.get("content-type") || "",
      text: bytes.toString("utf8"),
    };
  }
  throw new Error("网页重定向过多");
}

function clip(text) {
  const source = String(text || "").trim();
  if (source.length <= MAX_CHARS) return source;
  return `${source.slice(0, MAX_CHARS)}…`;
}

function pageText(html, contentType) {
  if (!/html|xml/i.test(contentType)) {
    return html.replace(/\s+\n/g, "\n").trim();
  }
  const $ = cheerio.load(html);
  $("script,style,noscript,svg").remove();
  const title = $("title").first().text().replace(/\s+/g, " ").trim();
  const body = $("body").text().replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return { title, body };
}

function excerpts(text, query) {
  const source = String(text || "");
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return [];
  const hay = source.toLowerCase();
  const parts = [];
  let from = 0;
  while (parts.length < 5) {
    const at = hay.indexOf(needle, from);
    if (at < 0) break;
    const start = Math.max(0, at - 80);
    const end = Math.min(source.length, at + query.length + 180);
    parts.push(source.slice(start, end).replace(/\s+/g, " ").trim());
    from = at + needle.length;
  }
  return parts;
}

async function fetchPage({ url, query }) {
  const page = await readPage(url);
  const extracted = pageText(page.text, page.type);
  const title = extracted.title || "";
  const body = extracted.body || extracted;
  const matched = excerpts(typeof body === "string" ? body : "", query);
  if (query && !matched.length) {
    return clip(`地址：${page.url}\n标题：${title}\n\n正文里没有「${query}」`);
  }
  const content = query ? matched.join("\n\n") : body;
  return clip(`地址：${page.url}\n标题：${title}\n\n${content}`);
}

function unwrapSearchUrl(href) {
  try {
    return new URL(href, "https://www.bing.com").href;
  } catch (error) {
    return href;
  }
}

async function searchWeb({ query }) {
  const keyword = String(query || "").trim();
  if (!keyword) throw new Error("缺少查询词");
  const target = `https://www.bing.com/search?q=${encodeURIComponent(keyword)}`;
  const page = await readPage(target, {
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    Accept: "text/html",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
  });
  const $ = cheerio.load(page.text);
  const results = [];
  $("#b_results .b_algo").each((_, element) => {
    if (results.length >= 5) return;
    const link = $(element).find("h2 a").first();
    const href = unwrapSearchUrl(link.attr("href") || "");
    const title = link.text().replace(/\s+/g, " ").trim();
    const snippet = $(element)
      .find(".b_caption p")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();
    if (!title || !href.startsWith("http")) return;
    results.push({ title, url: href, snippet });
  });
  if (!results.length) {
    return `没有查到与「${keyword}」相关的网页`;
  }
  return results
    .map((item, index) => `${index + 1}. ${item.title}\n${item.url}\n${item.snippet}`)
    .join("\n\n");
}

function textResult(text) {
  return { content: [{ type: "text", text: String(text || "") }] };
}

function errorResult(error) {
  return {
    isError: true,
    content: [{ type: "text", text: error.message || "网页工具失败" }],
  };
}

function createWebMcpServer() {
  const server = new McpServer({ name: "web", version: "1.0.0" });
  registerWebTools(server);
  return server;
}

function registerWebTools(server) {
  server.registerTool(
  "search_web",
  {
    description: "按关键词搜索公开网页，返回标题、地址和摘要。需要正文时再调用 fetch_page。",
    inputSchema: {
      query: z.string().describe("搜索关键词"),
    },
  },
  async ({ query }) => {
    try {
      return textResult(await searchWeb({ query }));
    } catch (error) {
      return errorResult(error);
    }
  },
);

server.registerTool(
  "fetch_page",
  {
    description:
      "打开一个 http(s) 网页并抽取正文。传入 query 时只返回包含该词的片段。不要用于内网地址。",
    inputSchema: {
      url: z.string().describe("网页地址，以 http:// 或 https:// 开头"),
      query: z.string().optional().describe("在正文中查找的词，可省略"),
    },
  },
  async ({ url, query }) => {
    try {
      return textResult(await fetchPage({ url, query }));
    } catch (error) {
      return errorResult(error);
    }
  },
);

}

function mountWebMcp(app) {
  app.post("/mcp", async (req, res) => {
    const server = createWebMcpServer();
    try {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
      res.on("close", () => {
        transport.close();
        server.close();
      });
    } catch (error) {
      console.error(error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  const methodNotAllowed = (_req, res) => {
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    });
  };
  app.get("/mcp", methodNotAllowed);
  app.delete("/mcp", methodNotAllowed);
}

function listen(port, host = "127.0.0.1") {
  const app = createMcpExpressApp({ host });
  mountWebMcp(app);
  return new Promise((resolve, reject) => {
    const httpServer = app.listen(port, host);
    httpServer.once("listening", () => resolve(httpServer));
    httpServer.once("error", reject);
  });
}

module.exports = { listen };

if (require.main === module) {
  const port = Number(process.env.MCP_WEB_PORT || 3101);
  listen(port)
    .then(() => {
      console.error(`web MCP listening on http://127.0.0.1:${port}/mcp`);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
