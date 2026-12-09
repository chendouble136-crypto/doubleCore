const fs = require("fs");
const path = require("path");
const Koa = require("koa");
const { getEnv } = require("./env");
const loadConfig = require("./loader/config");
const loadMiddleware = require("./loader/middleware");
const loadRouterSchema = require("./loader/routerSchema");
const loadController = require("./loader/controller");
const loadService = require("./loader/service");
const loadAgent = require("./loader/agent");
const loadSkill = require("./loader/skill");
const loadTool = require("./loader/tool");
const loadExtend = require("./loader/extend");
const loadRouter = require("./loader/router");

function registerGlobalMiddleware(app, filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const register = require(filePath);
  if (typeof register === "function") {
    register(app);
  }
}

function start(options = {}) {
  const app = new Koa();
  const port = Number(options.port || process.env.PORT) || 8080;
  const host = options.host || process.env.HOST || "0.0.0.0";
  app.baseDir = process.cwd();
  app.businessDir = path.join(app.baseDir, "./app");
  app.env = getEnv();

  app.options = {
    ...options,
    port,
    host,
  };
  app.config = {};

  loadConfig(app);
  console.log("config 扫描挂载完成");
  loadMiddleware(app);
  console.log("middleware 扫描挂载完成");
  loadRouterSchema(app);
  console.log("routerSchema 扫描挂载完成");
  loadController(app);
  console.log("controller 扫描挂载完成");
  loadService(app);
  console.log("service 扫描挂载完成");
  loadSkill(app);
  console.log("skill 扫描挂载完成");
  loadTool(app);
  console.log("tool 扫描挂载完成");
  loadAgent(app);
  console.log("agent 扫描挂载完成");
  loadExtend(app);
  console.log("extend 扫描挂载完成");
  const frameworkMiddleware = path.join(__dirname, "../app/middleware.js");
  const businessMiddleware = path.join(app.businessDir, "middleware.js");
  registerGlobalMiddleware(app, frameworkMiddleware);
  console.log("全局core 中间件 注册完成");

  if (path.resolve(frameworkMiddleware) !== path.resolve(businessMiddleware)) {
    registerGlobalMiddleware(app, businessMiddleware);
    console.log("全局业务中间件 注册完成");
  }

  loadRouter(app);
  console.log("router 注册完成");

  try {
    const server = app.listen(app.options.port, app.options.host, () => {
      console.log(
        `Koa server started at http://${app.options.host}:${app.options.port}`,
      );
    });

    server.on("error", (err) => {
      console.error("Failed to start Koa server:", err.message);
      process.exit(1);
    });
  } catch (err) {
    console.error("Failed to start Koa server:", err.message);
    process.exit(1);
  }
}

module.exports = {
  start,
};
