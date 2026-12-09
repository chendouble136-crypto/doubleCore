# doubleCore 框架缺口

对照当前仓库：约定加载和单次工具循环已经能跑通。业务项目要靠它稳定做接口、并快速做 agent，缺的是统一契约和会话级 harness。范围是本地 doubleCore 源码与 doubleCore-demo 的接法。

| 计数 | 含义 |
| --- | --- |
| 6 | 平台能力已接通 |
| 4 | 有骨架但不统一 |
| 1 | 单次请求内的工具循环 |
| 7 | agent harness 还没有 |

先补契约，再加会话。验签配置、错误码和 log4js 已经留了名字，运行时并没有收成一套。agent 这边一次提问里的工具循环是通的，下一次提问仍是新对话，业务项目也还不能把自己的 tool 放进项目里。

## 平台层：你点名的那些能力

来源：`core/loader`、`app/middleware`、`app/controllers/base`、`app/extend`、`app/webpack`、`app/pages/boot.js`。

| 能力 | 现在在哪 | 还差什么 |
| --- | --- | --- |
| 前端构建 | `frontendBuild`，开发端口 9002，生产压缩，antd 与框架同版本 | ssd 写的是扫描 `entry.*.js`，代码只认 `app/pages/index.js` |
| 前端入口 | `boot` 挂上路由、Redux、Ant Design，`$doublecoreCurl` 已能按 success 解包 | 没有 agent 对话页，curl 默认 60 秒，多轮工具调用容易顶满 |
| 后端约定 | 按目录挂 config、middleware、router-schema、controller、service、router、extend | controller 方法要自己 bind，否则 `this.success` 是 undefined |
| 验签 | 业务配置里有 `apiSignVerify.whiteList`，前端认识 code 445 | 框架不读这项配置。登录 JWT 写在 demo 的 middleware 里，白名单也和配置不一致 |
| 参数校验 | 业务 `app/router-schema` 用 Ajv 校验 headers、body、query、params | 校验失败是 HTTP 200、code 442；agent 的 `/api/ai/agent/run` 没有 schema |
| 异常处理 | error-handler 包住路由，记日志后返回统一文案 | 字段写成 `succes`，HTTP 200。真实错误被盖住，和 `fail()` 的 HTTP 500 不是一种结构 |
| 成功结构 | `success()` 固定 `{ success, message, data }` | 前端还读取 `metadata`，基类没有这个字段，列表总数只能塞进 data |
| 错误结构 | `fail()`、校验、异常、demo 登录失效各写各的 | 收成一张码表：200 业务包、code、message、data。445 验签，442 参数，401 登录 |
| 数据库 | `config.db` 存在时挂上 knex | 没有连接检查、事务和迁移。不配数据库时 `app.extend.database` 是 undefined |
| log4js | 非 locale 环境走 log4js，按天切文件 | category 引用了不存在的 appender `file`。locale 直接用 console，AI 路径又单独 `console.error` |

## Agent harness：一次提问里有什么

`POST /api/ai/agent/run` 只做一件事：用 `agentName` 取出 prompt 和工具，在这一次 HTTP 请求里循环调用模型。深圳天气那次是 2 轮模型加 1 次本地 `get_weather`，然后把最终文字放进 `data`。循环结束在这次请求里，没有会话。

| Harness 部件 | 现状 | 业务项目实际能做的 |
| --- | --- | --- |
| Agent 装载 | 扫描业务 `app/agent/*.js`，`promptFile` 相对 agent 文件解析 | 放一个 agent 文件就能被 `agentName` 调到 |
| Tool | 只扫描框架自己的 `app/ai/tools`，demo 改不了这个目录 | 要新工具就得改 doubleCore，业务仓库加文件不会被挂上 |
| Skill | 扫描业务 `app/skill`，和 tool 用同一套 name、description、execute | 没有独立的技能说明或资源。名字对不上时 `buildContext` 会直接抛 |
| 模型循环 | 按 `function_call` 执行工具，用 `previous_response_id` 续同一轮提问 | 请求体写死 Responses API，第二轮 model 写死 `grok-4.7`。轮数用尽时函数没有 return，接口 `data` 变成 null |
| 运行记录 | 没有 `threadId`，不存消息，不记每一轮和每一次工具 | 下一次用户提问无法接着上次的工具结果说 |

## 建议补的顺序

### 先让框架的接口契约稳定

做成框架默认中间件：读取 `apiSignVerify`，校验签名或登录态，白名单走配置。`success`、`fail`、参数校验、异常处理共用 `{ success, code, message, data }`。修正 log4js 的 appender 名，locale 也走同一 logger，请求日志不要打出 cookie 和密钥。

### 再让业务项目能定义自己的 agent

工具同时扫描框架目录和业务 `app/ai/tools`，业务同名文件覆盖框架。agent 配置在启动时校验：prompt 必须是字符串，tools 和 skills 必须是已装载的名字。模型调用收成一个适配层，循环只认识统一的 text、toolCalls、responseId、usage。跑完固定返回这段结构，轮数用尽时返回明确错误，而不是 null。

### 最后补会话级 harness

用 `threadId` 保存消息，下一次 run 带上这段历史。流式输出模型增量、工具开始和工具结束。agent 增加职责说明后，入口可以在多个 agent 里选择；选不准就退回调用方传入的 `agentName`。每一轮把 agent、模型、工具名、耗时和错误记到框架日志里。
