# doubleCore

业务项目安装 doublecore 后使用这份约束。页面、提交和推远程都按下面执行。
找业内方案设计或者说明了只分析的时候，不用读我，直接跳过

## 开发到推送

用户没有明确说执行、实现或修改时，只分析，不改文件。

动手时只改任务点名的文件。不顺手加依赖、配置项或未要求的能力。

1. 前端从业务仓 `app/pages/index.js` 进入，调用 `$doublecoreBoot`。数据请求用 `$doublecoreCurl`。流式对话读 SSE，不放进 `curl`。
2. 本地开发在业务仓开两个进程：`npm run build:dev`（前端，9002，含 HMR）和 `npm start`（服务）。生产构建用 `npm run build:prod`。
3. 提交前在框架仓执行 `npm run lint`。pre-commit 会再跑一遍。
4. 提交说明使用 `type: 为什么这样改`。`type` 只能是 `feat`、`fix`、`docs`、`style`、`refactor`、`perf`、`test`、`chore`、`revert`。不要用 `update`。
5. 不提交 `.env`、密钥、`cookies.txt`。不修改 git config，不使用 `--no-verify`，不 force push。
6. 只有用户明确要求时才 `git push`。

## 提交与推送

提交说明一行说清原因，不写文件清单。

```
feat: 让历史会话打开后仍能跳到对应 trace

fix: 避免未注册工具中断整次 agent 运行
```

允许的 type：`feat`、`fix`、`docs`、`style`、`refactor`、`perf`、`test`、`chore`、`revert`。`update` 会被 commit-msg 钩子拒绝。

提交前确认没有密钥、`.env`、`cookies.txt`。钩子失败时修好再新建一次提交，不使用 `--no-verify`，也不 `--amend` 去绕过失败。

推送只在用户明确要求时进行。不改 git config，不 force push 到 `main` 或 `master`。

## 前端

框架提供启动、路由、状态、请求和组件库。业务页面只填自己的交互，不另起一套前端架构。

页面入口只有业务仓的 `app/pages/index.js`。构建器不扫描其他 `entry.*.js`。

```js
import bootstrap from "$doublecoreBoot";
import App from "./app";
import reducers from "./store";
import routes from "./routes";

bootstrap(App, { routes, reducers });
```

### 路由

- 新页面放在 `app/pages/view/<name>/`，在 `app/pages/routes.js` 注册。
- 路由组件写成 `() => React.lazy(() => import(...))`，由 `bootstrap` 包一层 `Suspense`。
- 全站只有 `bootstrap` 里的一个 `BrowserRouter`。页面和布局里不再创建。
- 需要登录后才看见的页面放在现有 `Layouts` 的 `children` 里。

### 状态

- 只在当前页面用的输入、加载中、列表，用组件 state。
- 跨页面共享的数据放进传给 `bootstrap` 的 `reducers`。
- 同一份数据只留一份。接口结果不要再复制进第二套 store。

### 请求

- 普通接口只用 `$doublecoreCurl`。它认 `{ success, code, message, data }`。
- 调用方先看 `success`。失败提示由 `curl` 弹出，页面不要再包一层 `axios`。
- 流式接口单独读 `text/event-stream`，不要塞进 `curl`。
- 密钥、token、数据库地址不写进页面，也不打进前端包。

### 页面

- 组件用框架别名里的 `antd`。业务仓不另装 Ant Design、Element 或第二套路由。
- 两个以上页面共用的块放在 `app/pages/widgets`。只用一次的留在该页面目录，样式用同目录的 `.less`。
- 会发请求的页面要有加载中、空数据和失败三种样子。列表和步骤很长时，操作按钮留在用户先看见的位置。
- 改完页面后，按真实路径点一遍：打开、提交、刷新，以及从别的页面带着参数进来。
