module.exports = (app) => {
  const BaseController = require("../base")(app);
  return class RAGController extends BaseController {
    async ingest(ctx) {
      const { department = "default" } = ctx.request.body || {};
      try {
        const result = await app.services.ai.rag.ingest({ department });
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[RAGController] ingest error");
      }
    }
    async search(ctx) {
      const { input, department = "default", topK } = ctx.request.body;
      try {
        const result = await app.services.ai.rag.search({
          input,
          department,
          topK,
        });
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[RAGController] search error");
      }
    }
  };
};
