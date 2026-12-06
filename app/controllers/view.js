module.exports = (app) => {
  class ViewController {
    async renderPage(ctx) {
      const { query, params } = ctx;
      app.extend.logger.info(
        `[View Controller] query: ${JSON.stringify(query)}`,
      );
      app.extend.logger.info(
        `[View Controller] params: ${JSON.stringify(params)}`,
      );
      await ctx.render(`dist/index`, {
        name: app?.options?.name || "",
        projKey: query?.projKey || "",
        env: app?.env,
        options:
          typeof app?.options === "string"
            ? app?.options
            : JSON.stringify(app?.options),
      });
    }
  }

  return ViewController;
};
