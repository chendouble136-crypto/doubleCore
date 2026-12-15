const OBSERVATION_LIMIT = 4000;

function clipObservation(value) {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? null);
  if (text.length <= OBSERVATION_LIMIT) return text;
  return `${text.slice(0, OBSERVATION_LIMIT)}…`;
}

// interface ThreadCheckpoint {
//   threadId: string;
//   messages: MemoryEntry[];
//   updatedAt: number;
// }
module.exports = (app) => {
  class ThreadService {
    constructor() {
      const memory = app.config.ai.store.memory;
      this.recentTokens = memory.recentTokens || 8000;
      this.summaryTokens = memory.summaryTokens || 1500;
    }

    createThreadId() {
      return crypto.randomUUID();
    }

    ensureThreadId(threadId) {
      return threadId ?? this.createThreadId();
    }

    // 中文大约 1.5 token，其余大约 0.25。只用来判断最近几轮能不能放进预算。
    estimateTokens(text) {
      let tokens = 0;
      for (const char of String(text || "")) {
        tokens += char.codePointAt(0) > 255 ? 1.5 : 0.25;
      }
      return Math.ceil(tokens);
    }

    messageTokens(message) {
      return this.estimateTokens(this.toPromptMessage(message).content);
    }

    // 从最新一轮往前装，直到再加一整轮就会超过 recentTokens。最新一轮即使超长也保留。
    selectRecent(messages) {
      const source = messages || [];
      const turns = [];
      for (let index = 0; index < source.length; ) {
        const user = source[index];
        const assistant = source[index + 1];
        if (user?.role === "user" && assistant?.role === "assistant") {
          turns.push(source.slice(index, index + 2));
          index += 2;
        } else {
          turns.push(source.slice(index, index + 1));
          index += 1;
        }
      }
      const costs = turns.map((turn) =>
        turn.reduce((sum, message) => sum + this.messageTokens(message), 0),
      );
      let used = 0;
      let keepFrom = turns.length;
      for (let index = turns.length - 1; index >= 0; index -= 1) {
        if (keepFrom !== turns.length && used + costs[index] > this.recentTokens) {
          break;
        }
        used += costs[index];
        keepFrom = index;
      }
      const overflowCount = turns
        .slice(0, keepFrom)
        .reduce((count, turn) => count + turn.length, 0);
      return {
        recent: source.slice(overflowCount),
        overflow: source.slice(0, overflowCount),
      };
    }

    appendTurn(checkpoint, input, output, observations = [], runId) {
      const assistant = {
        role: "assistant",
        content: output,
      };
      if (runId) {
        assistant.runId = runId;
      }
      // 工具结果跟在这轮回答上。下一轮只读 checkpoint，不写进去就看不到检索原文。
      if (observations.length) {
        assistant.observations = observations.map((item) => ({
          name: item.name,
          args: item.args,
          ok: Boolean(item.ok),
          result: clipObservation(item.result),
        }));
      }
      return {
        ...checkpoint,
        messages: [
          ...checkpoint.messages,
          {
            role: "user",
            content: input,
          },
          assistant,
        ],
        updatedAt: Date.now(),
      };
    }

    // 发给模型时展开成正文。接口只认 role 和 content，不能把 observations 原样传过去。
    toPromptMessage(message) {
      const content = message?.content ?? "";
      const observations = message?.observations;
      if (message?.role !== "assistant" || !observations?.length) {
        return { role: message.role, content };
      }
      const notes = observations
        .map((item) => {
          const head = `${item.name}(${JSON.stringify(item.args || {})})`;
          const body = item.ok ? item.result : `失败: ${item.result}`;
          return `${head}\n${body}`;
        })
        .join("\n\n");
      return {
        role: "assistant",
        content: `工具结果：\n${notes}\n\n回答：\n${content}`,
      };
    }
  }
  return ThreadService;
};
