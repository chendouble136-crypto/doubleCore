module.exports = (app) => {
  class BaseController {
    constructor() {
      this.app = app;
      this.config = app.config;
    }

    success(ctx, data = null, message = 'success') {
      ctx.status = 200;
      ctx.body = {
        success: true,
        message,
        data,
      };
    }

    fail(ctx, message = 'fail', data = null) {
      ctx.status = 500;
      ctx.body = {
        success: false,
        message,
        data,
      };
    }
  }

  return BaseController;
};
