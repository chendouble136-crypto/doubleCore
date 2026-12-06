const path = require('path');
const express = require('express');
const webpack = require('webpack');
const webpackDevMiddleware = require('webpack-dev-middleware');
const webpackHotMiddleware = require('webpack-hot-middleware');
const { createProxyMiddleware } = require('http-proxy-middleware');

function startDevServer(options = {}) {
  const config = require('./config/webpack.dev');
  const port = Number(options.port) || 9002;
  const host = options.host || '0.0.0.0';
  const compiler = webpack(config);
  const app = express();

  if (options?.proxy) {
    console.log('proxy', options.proxy);
    app.use(createProxyMiddleware({
      target: options.proxy?.target || 'http://localhost:3002',
      pathFilter: '/api',
    }));
  }

  app.use(webpackDevMiddleware(compiler, {
    writeToDisk: (filePath) => filePath.endsWith('.html'),
    publicPath: config.output.publicPath,
    // headers 配置
		
		stats: {
			colors: true
		}
  }));
  app.use(webpackHotMiddleware(compiler, {
    path: '/__webpack_hmr',
    heartbeat: 2000,
  }));


  app.use(express.static(path.join(process.cwd(), '/app/public/dist/')));

  app.get(/^(?!\/?api).+$/, (req, res) => {
    res.sendFile(path.join(process.cwd(), '/app/public/dist/index.html'));
  });

  const server = app.listen(port, host, () => {
    const displayHost = host === '0.0.0.0' ? 'localhost' : host;
    console.log(`前端开发服务已启动: http://${displayHost}:${port}`);
    const publicPath = config.output.publicPath.endsWith('/')
      ? config.output.publicPath
      : `${config.output.publicPath}/`;
    const pagePath = `${publicPath}index.html`;
    const pageUrl = /^https?:\/\//.test(pagePath)
      ? pagePath
      : `http://${displayHost}:${port}${pagePath}`;
    console.log(`  ${pageUrl}`);
  });

  server.on('error', (err) => {
    console.error('前端开发服务启动失败:', err.message);
    process.exit(1);
  });

  return server;
}

module.exports = startDevServer;
