const STEP_TYPE = {
  PLAN: "plan",
  SKILL: "skill",
  TOOL: "tool",
  OBSERVE: "observe",
  FINAL: "final",
  GUARDRAIL: "guardrail",
  DELEGATION: "delegation",
};

// interface RunResult {
//   runId: string;
//   output: string;
//   input: string;
//   agentName: string;
//   steps: Step[];
//   threadId: string;
//   createdAt: number;
// }

module.exports = (app) => {
  class TraceService {
    constructor() {
      this.activeRun = new Map(); // 以runId为键，存储会话数据
    }

    createRun({ input, agentName, threadId }) {
      const runId = crypto.randomUUID();
      const now = Date.now();
      const run = {
        runId,
        agentName,
        input,
        steps: [],
        createdAt: now,
        threadId,
      };
      this.activeRun.set(runId, run);
      return runId;
    }

    addRunStep(runId, step) {
      const run = this.activeRun.get(runId);
      if (!run) {
        return;
      }
      run.steps.push(step);
      app.services.ai.fileTraceStore.save(run);
    }

    load(runId) {
      return app.services.ai.fileTraceStore.load(runId);
    }

    loadAll() {
      return app.services.ai.fileTraceStore.loadAll();
    }

    finalizeRun(runId, output) {
      const run = this.activeRun.get(runId);
      if (!run) {
        return;
      }
      run.output = output;
      app.services.ai.fileTraceStore.save(run);
      this.activeRun.delete(runId);
    }
  }
  return TraceService;
};

module.exports.STEP_TYPE = STEP_TYPE;
