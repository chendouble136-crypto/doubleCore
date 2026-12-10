module.exports = (app) => {
  const BaseController = require("./base")(app);
  return class TraceController extends BaseController {
    async getTrace(ctx) {
      const { runId } = ctx.params;
      try {
        const result = app.services.ai.fileTraceStore.load(runId);
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[TraceController] ai.fileTraceStore.load error");
      }
    }
  };
};
