module.exports = (app, router) => {
  const AgentController = app.controllers.ai.agent;
  router.post("/api/ai/agent/run", AgentController.run.bind(AgentController));
};
