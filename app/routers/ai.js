module.exports = (app, router) => {
  const AgentController = app.controllers.ai.agent;
  const TraceController = app.controllers.ai.trace;
  const CheckpointController = app.controllers.ai.thread;
  const RAGController = app.controllers.ai.rag;
  router.post("/api/ai/agent/run", AgentController.run.bind(AgentController));
  router.post(
    "/api/ai/agent/run/stream",
    AgentController.runStream.bind(AgentController),
  );
  router.get(
    "/api/ai/trace/list",
    TraceController.getTraceList.bind(TraceController),
  );
  router.get(
    "/api/ai/trace/:runId",
    TraceController.getTrace.bind(TraceController),
  );

  router.get(
    "/api/ai/checkpoint/list",
    CheckpointController.getCheckpointList.bind(CheckpointController),
  );
  router.get(
    "/api/ai/checkpoint/:threadId",
    CheckpointController.getCheckpoint.bind(CheckpointController),
  );
  router.get(
    "/api/ai/rag/documents",
    RAGController.listDocuments.bind(RAGController),
  );
  router.post(
    "/api/ai/rag/documents",
    RAGController.uploadDocument.bind(RAGController),
  );
  router.delete(
    "/api/ai/rag/documents/:docId",
    RAGController.deleteDocument.bind(RAGController),
  );
  router.delete(
    "/api/ai/rag/chunks/:id",
    RAGController.deleteChunk.bind(RAGController),
  );
  router.post("/api/ai/rag/ingest", RAGController.ingest.bind(RAGController));

  router.post("/api/ai/rag/search", RAGController.search.bind(RAGController));
};
