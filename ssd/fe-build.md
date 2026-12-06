# 编写构建前端应用的工程化核心代码

# 目标

第三方业务项目通过调用从该项目直接导出的frontendBuild方法直接开始构建本地 生产/开发环境 的前端应用

##开发环境/生产环境公共配置

1.react、ES+ js、 css、less、png/svg/img/png的编译
2.支持对路径node_modules第三方依赖的代码抽离生成vendor.js，对路径common/widgets模块代码抽离生成common.js，被引入两次就需要抽离到该包中，对node_modules路径的抽离优先级高于路径common/widgets
3.扫描第三方业务项目路径app/pages/下定义的所有符合"entry.*.js"命名的js文件，注册为webpack的入口，并配置对应的html-webpack-plugin，html-webpack-plugin的产物生成路径为业务项目的app/public/dist下，模板使用当前项目路径下的app/public/entry.tpl

##开发环境

需要支持本地模块热更新，开启本地express服务，默认端口号9002

##生产环境

支持多核压缩编译

##技术栈

使用webpack相关技术生态构建应用

# 交付

生成app/webpack目录，目录下生成dev.js和prod.js分别读取app/webpack/config目录下的webpack.dev.js和webpack.prod.js, app/webpack/config目录下还有一个webpack.base.js作为dev和prod环境的公共配置被config目录下的webpack.dev.js和webpack.prod.js作为依赖引入合并webpack配置
