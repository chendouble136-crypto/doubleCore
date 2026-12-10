module.exports = (app) => {
  const BaseController = require("../base")(app);
  class ThreadController extends BaseController {
    async getCheckpointList(ctx) {
      try {
        const checkpointService = await app.services.ai.checkpoint.loadAll();
        this.success(ctx, checkpointService);
      } catch (error) {
        this.fail(ctx, "[ThreadController] getThreadList error");
      }
    }
    getCheckpoint(ctx) {
      try {
        const { threadId } = ctx.params;
        const checkpoint = app.services.ai.checkpoint.load(threadId);
        this.success(ctx, checkpoint);
      } catch (error) {
        this.fail(ctx, "[ThreadController] getCheckpoint error");
      }
    }
  }
  return ThreadController;
};
