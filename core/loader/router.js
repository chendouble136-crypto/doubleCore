const fs = require('fs');
const path = require('path');
const Router = require('koa-router');

function collectRouterFiles(dir, files, nested) {
  fs.readdirSync(dir).forEach((file) => {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      if (nested) {
        collectRouterFiles(filePath, files, true);
      }
      return;
    }
    if (path.extname(file) === '.js') {
      files.push(filePath);
    }
  });
}

function registerRouterFiles(app, router, dir, nested) {
  if (!fs.existsSync(dir)) {
    return;
  }

  const files = [];
  collectRouterFiles(dir, files, nested);
  files.sort((left, right) => left.localeCompare(right));
  files.forEach((filePath) => {
    const register = require(filePath);
    if (typeof register === 'function') {
      register(app, router);
    }
  });
}

function loadRouter(app) {
  const router = new Router();
  const frameworkRouterDir = path.join(__dirname, '../../app/routers');
  const businessRouterDir = path.join(app.businessDir, './routers');
  registerRouterFiles(app, router, frameworkRouterDir, false);
  registerRouterFiles(app, router, businessRouterDir, true);

  app.use(router.routes());
  app.use(router.allowedMethods());
}

module.exports = loadRouter;
