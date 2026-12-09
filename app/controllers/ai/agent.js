module.exports = (app) => {
  const BaseController = require("../base")(app);
  return class AgentController extends BaseController {
    async run(ctx) {
      const { input, agentName, threadId } = ctx.request.body;
      try {
        const result = await app.services.ai.runtime.run({
          input,
          agentName,
          threadId,
        });
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[AgentController] ai.runtime.run error");
      }
    }
  };
};
