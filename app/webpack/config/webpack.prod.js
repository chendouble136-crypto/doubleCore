const merge = require('webpack-merge');
const path = require('path');
const TerserPlugin = require('terser-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CSSMinimizerPlugin = require('css-minimizer-webpack-plugin');
const HtmlWebpackInjectAttributesPlugin = require('html-webpack-inject-attributes-plugin');
const CleanWebpackPlugin = require('clean-webpack-plugin');

const createBaseConfig = require('./webpack.base');

module.exports = merge.smartStrategy({
  'module.rules.use': 'replace',
})(createBaseConfig, {
  mode: 'production',
  devtool: false,
  	// 生产环境的 output 配置
	output: {
		filename: 'js/[name]_[chunkhash:8].bundle.js',
		path: path.join(process.cwd(), './app/public/dist/'),
		publicPath: '/dist/',
		crossOriginLoading: 'anonymous'
	},
  module: {
    rules: [{
      test: /\.css$/,
      use: [
        MiniCssExtractPlugin.loader,
        require.resolve('css-loader'),
      ],
    }, {
      test: /\.less$/,
      use: [
        MiniCssExtractPlugin.loader,
        require.resolve('css-loader'),
        require.resolve('less-loader'),
      ],
    }],
  },
	// webpack 不会有大量 hints 信息，默认为 warning
	performance: {
		hints: false
	},
  plugins: [
		// 每次 build 前，清空 public/dist 目录
		new CleanWebpackPlugin(['public/dist'], {
			root: path.resolve(process.cwd(), './app/'),
			exclude: [],
			verbose: true,
			dry: false
		}),
		// 提取 css 的公共部分，有效利用缓存
		new MiniCssExtractPlugin({
			filename: 'css/[name]_[contenthash:8].bundle.css',
			chunkFilename: 'css/[name]_[contenthash:8].bundle.css',
		}),
		// 浏览器在请求资源时不发送用户的身份凭证
		new HtmlWebpackInjectAttributesPlugin({
			crossorigin: 'anonymous'
		})
	],
  optimization: {
    minimize: true,
    minimizer: [
      new TerserPlugin({
        parallel: true,
      }),
      new CSSMinimizerPlugin({
        parallel: true,
      }),
    ],
  },
});
