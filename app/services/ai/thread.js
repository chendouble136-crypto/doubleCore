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

    appendTurn(checkpoint, input, output) {
      return {
        ...checkpoint,
        messages: [
          ...checkpoint.messages,
          {
            role: "user",
            content: input,
          },
          {
            role: "assistant",
            content: output,
          },
        ],
        updatedAt: Date.now(),
      };
    }
  }
  return ThreadService;
};
