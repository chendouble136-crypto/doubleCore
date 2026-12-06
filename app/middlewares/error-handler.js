module.exports = (app) => {
  return async (ctx, next) => {
    try {
      await next();
    } catch (error) {
      //异常处理
      const { status, message, detail } = error;
      app.extend.logger.info(`[Error Handler] ${JSON.stringify(error)}`); 
      app.extend.logger.error(`[Exception]`, error); 
      app.extend.logger.error(`[Exception]`, status, message, detail); 

      if (message && message.indexOf('template not found') > -1) {
        // 页面重定向
        // ctx.status = 302; // 临时重定向
        // ctx.redirect(`${app.options?.homePage}`);
        return;
      }

      const resBody = {
        succes: false,
        code: 50000,
        message: '网络异常 请稍后重试'
      }

      ctx.status = 200;
      ctx.body = resBody;
    }
  };
};