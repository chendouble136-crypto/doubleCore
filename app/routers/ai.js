module.exports = (app, router) => {
  const AgentController = app.controllers.ai.agent;
  const TraceController = app.controllers.trace;
  router.post("/api/ai/agent/run", AgentController.run.bind(AgentController));
  router.post(
    "/api/ai/agent/run/stream",
    AgentController.runStream.bind(AgentController),
  );
  router.get(
    "/api/ai/trace/:runId",
    TraceController.getTrace.bind(TraceController),
  );
};
