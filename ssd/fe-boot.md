#背景
需要生成一个boot方法，接收App入口组件和应用相关配置（routes，store），最终在boot方法内部完成react应用的挂载，routes注册，store注册，完整ant design的按需加载配置，全局样式的导入等，这里需要涉及到更新webpack关于对ant design组件的按需加载，同时也需要让业务项目可以和当前项目使用同一版本的ant design， 让业务项目快速构建前端页面

#目标
1.完成routes注册 -> react-router
2.完成store注册 -> redux相关生态
3.在webpack配置中新增 ant design的按需加载配置，全局样式的导入等，并且让业务项目可以和当前项目使用同一版本的ant design
4.在webpack配置中新增$doublecoreBoot的路径别名指向这个导出的boot方法，这样业务项目中可以直接import这个模块的路径别名使用

#交付

这个boot方法最终由当前项目目录app/pages/boot.js导出