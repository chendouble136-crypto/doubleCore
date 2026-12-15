const fs = require('fs');
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

const frameworkRoot = path.resolve(__dirname, '../../..');
const templatePath = path.resolve(frameworkRoot, 'app/public/entry.tpl');

function getBusinessRoot() {
  return process.cwd();
}

function resolveFrameworkPackage(name) {
  return path.dirname(require.resolve(`${name}/package.json`));
}

const businessRoot = getBusinessRoot();
const entryFile = path.join(businessRoot, 'app/pages/index.js');

if (!fs.existsSync(entryFile)) {
  throw new Error(`未找到页面入口: ${entryFile}`);
}

const htmlPlugin = new HtmlWebpackPlugin({
  template: templatePath,
  filename: 'index.html',
  chunks: ['index'],
  inject: 'body',
  minify: false,
});

  module.exports = {
    entry: {
      index: entryFile,
    },
    target: 'web',
    resolveLoader: {
      modules: [path.resolve(frameworkRoot, 'node_modules')],
    },
    resolve: {
      extensions: ['.js', '.jsx', '.less', '.css', '.json'],
      alias: {
        $doublecoreBoot: path.resolve(frameworkRoot, 'app/pages/boot.js'),
        react: resolveFrameworkPackage('react'),
        'react-dom': resolveFrameworkPackage('react-dom'),
        'react-router': resolveFrameworkPackage('react-router'),
        'react-router-dom': resolveFrameworkPackage('react-router-dom'),
        redux: resolveFrameworkPackage('redux'),
        'react-redux': resolveFrameworkPackage('react-redux'),
        '@reduxjs/toolkit': resolveFrameworkPackage('@reduxjs/toolkit'),
        antd: resolveFrameworkPackage('antd'),
        '@ant-design/icons': resolveFrameworkPackage('@ant-design/icons'),
        $doublecoreCurl: path.resolve(__dirname, '../../pages/common/curl.js'),
				$doublecoreUtils: path.resolve(__dirname, '../../pages/common/utils.js'),
      },
    },
    module: {
      rules: [
        {
          test: /\.jsx?$/,
          exclude: /node_modules[\\/](?!@double2chen[\\/]double-core)/,
          use: {
            loader: require.resolve('babel-loader'),
            options: {
              babelrc: false,
              configFile: false,
              presets: [
                [require.resolve('@babel/preset-env'), { modules: false }],
                [require.resolve('@babel/preset-react'), { runtime: 'automatic' }],
              ],
              plugins: [
                [require.resolve('babel-plugin-import'), {
                  libraryName: 'antd',
                  libraryDirectory: 'es',
                  style: false,
                }, 'antd'],
              ],
            },
          },
        },
        {
          test: /\.css$/,
          use: [
            require.resolve('style-loader'),
            require.resolve('css-loader')
          ]
        },
        {
          test: /\.less$/,
          use: [
            require.resolve('style-loader'),
            require.resolve('css-loader'),
            require.resolve('less-loader')
          ]
        },
        {
          test: /\.(png|jpe?g|gif|svg|webp|ico)$/i,
          type: 'asset',
          parser: {
            dataUrlCondition: {
              maxSize: 8 * 1024,
            },
          },
        },
      ],
    },
    optimization: {
      splitChunks: {
        chunks: 'all',
        cacheGroups: {
          vendor: {
            test: /[\\/]node_modules[\\/]/,
            name: 'vendor',
            chunks: 'all',
            minChunks: 2,
            minSize: 0,
            priority: 20,
            reuseExistingChunk: true,
          },
          common: {
            test: /[\\/]common[\\/]widgets[\\/]/,
            name: 'common',
            chunks: 'all',
            minChunks: 2,
            minSize: 1,
            priority: 10,
            reuseExistingChunk: true,
          },
          default: false,
          defaultVendors: false,
        },
      },
      // 将 webpack 运行时生成的代码打包到 runtime.js 
		  runtimeChunk: true
    },
    plugins: [htmlPlugin],
  };
