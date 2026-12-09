const path = require("path");
const fs = require("fs");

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
      this.traceStore = new FileTraceStore(app); // 以runId/traceId为键，存储会话数据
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
      this.traceStore.save(run);
    }

    finalizeRun(runId, output) {
      const run = this.activeRun.get(runId);
      if (!run) {
        return;
      }
      run.output = output;
      this.traceStore.save(run);
      this.activeRun.delete(runId);
    }
  }
  return TraceService;
};

class FileTraceStore {
  constructor(app) {
    const dirPath = path.join(app.baseDir, app.config.ai.store.trace);
    this.dirPath = dirPath;
    fs.mkdirSync(dirPath, { recursive: true });
  }

  load(runId) {
    const filePath = path.join(this.dirPath, `${runId}.json`);
    const data = fs.readFileSync(filePath, "utf8");
    return JSON.parse(data);
  }

  save(run) {
    const filePath = path.join(this.dirPath, `${run.runId}.json`);
    fs.writeFileSync(filePath, JSON.stringify(run, null, 2));
  }
}

module.exports.STEP_TYPE = STEP_TYPE;
