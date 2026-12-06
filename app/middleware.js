const path = require('path');
const bodyParser = require('koa-bodyparser');
const koaStatic = require('koa-static');
const koaNunjucks = require('koa-nunjucks-2');
const apiParamsVerify = require('./middlewares/api-params-verify');
const errorHandler = require('./middlewares/error-handler');

module.exports = (app) => {
  const staticRoot = path.join(__dirname, './public');
  const viewRoot = path.join(app.baseDir, './app/public');

  app.use(koaStatic(staticRoot, {
    noCache: true,
    trimBlocks: true,
  }));
  app.use(koaStatic(viewRoot, {
    noCache: true,
    trimBlocks: true,
  }));
  app.use(koaNunjucks({
    ext: 'html',
    path: viewRoot,
    nunjucksConfig: {
      trimBlocks: true,
    },
  }));

  app.use(bodyParser({
    formList: '1000mb',
    enableTypes: [ 'form', 'json', 'text' ]
  }));
  app.use((ctx, next) => apiParamsVerify(app)(ctx, next));
  app.use((ctx, next) => errorHandler(app)(ctx, next));
};
