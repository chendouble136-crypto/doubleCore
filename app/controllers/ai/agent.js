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

    async runStream(ctx) {
      const { input, agentName, threadId } = ctx.request.body;
      ctx.respond = false;
      ctx.res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });

      const writeEvent = (event, data) => {
        if (ctx.res.writableEnded) {
          return;
        }
        ctx.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      try {
        await app.services.ai.runtime.runStream(
          { input, agentName, threadId },
          ({ event, data }) => writeEvent(event, data),
        );
      } catch (error) {
        writeEvent("error", {
          message: "[AgentController] ai.runtime.runStream error",
        });
      } finally {
        if (!ctx.res.writableEnded) {
          ctx.res.end();
        }
      }
    }
  };
};
