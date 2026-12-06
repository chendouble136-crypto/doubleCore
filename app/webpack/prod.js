const webpack = require('webpack');

function loadConfig() {
  const configPath = require.resolve('./config/webpack.prod');
  const basePath = require.resolve('./config/webpack.base');
  delete require.cache[basePath];
  delete require.cache[configPath];
  return require(configPath);
}

function buildProd() {
  const config = loadConfig();
  const compiler = webpack(config);

  return new Promise((resolve, reject) => {
    compiler.run((err, stats) => {
      if (err) {
        reject(err);
        return;
      }

      console.log(stats.toString({
        colors: true,
        modules: false,
        children: false,
      }));

      compiler.close((closeErr) => {
        if (closeErr) {
          reject(closeErr);
          return;
        }
        if (stats.hasErrors()) {
          reject(new Error('前端生产构建失败'));
          return;
        }
        console.log(`前端生产构建完成: ${config.output.path}`);
        resolve(stats);
      });
    });
  });
}

module.exports = buildProd;
