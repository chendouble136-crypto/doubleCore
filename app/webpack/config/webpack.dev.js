const path = require('path');
const webpack = require('webpack');
const merge = require('webpack-merge');
const baseConfig = require('./webpack.base');

// devServer 配置
const DEV_SERVER_CONFIG = {
	HOST: '127.0.0.1',
	PORT: 9002,
	HMR_PATH: '__webpack_hmr', // 官方规定
	TIMEOUT: 20000
};

const hotClient = `${require.resolve('webpack-hot-middleware/client')}?path=http://${DEV_SERVER_CONFIG.HOST}:${DEV_SERVER_CONFIG.PORT}/${DEV_SERVER_CONFIG.HMR_PATH}&timeout=${DEV_SERVER_CONFIG.TIMEOUT}&reload=true`;

baseConfig.entry.index = [hotClient].concat(baseConfig.entry.index);

module.exports = merge.smart(baseConfig, {
  mode: 'development',
  devtool: 'eval-cheap-module-source-map',
  output: {
    filename: 'js/[name]_[chunkhash:8].bundle.js',
    path: path.resolve(process.cwd(), './app/public/dist/'),
    publicPath: '/dist/',
    globalObject: 'this',
  },
  plugins: [
    new webpack.HotModuleReplacementPlugin({
      multiStep: false,
    }),
  ],
});
