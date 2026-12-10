module.exports = (app) => {
  const BaseController = require("../base")(app);
  return class TraceController extends BaseController {
    async getTrace(ctx) {
      const { runId } = ctx.params;
      try {
        const result = app.services.ai.trace.load(runId);
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[TraceController] ai.trace.load error");
      }
    }

    async getTraceList(ctx) {
      try {
        const result = app.services.ai.trace.loadAll();
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[TraceController] ai.trace.loadAll error");
      }
    }
  };
};
