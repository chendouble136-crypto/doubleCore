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
      this.maxTurns = app.config.ai.store.memory.maxTurns;
    }

    createThreadId() {
      return crypto.randomUUID();
    }

    ensureThreadId(threadId) {
      return threadId ?? this.createThreadId();
    }

    truncateCheckpoint(messages, maxTurn) {
      let limit = this.maxTurns || maxTurn;
      if (messages.length <= limit) {
        return messages;
      }
      return messages.slice(-limit);
    }

    appendTurn(checkpoint, input, output, observations = []) {
      const assistant = {
        role: "assistant",
        content: output,
      };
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
