const { STEP_TYPE } = require("./trace");
const MAX_TURNS = 5; // 设置最大轮数，防止无限循环

module.exports = (app) => {
  // interface RunResult {
  //   runId: string;
  //   output: string;
  //   steps: Step[];
  //   threadId: string;
  // }

  // type StepType =
  // | 'plan'
  // | 'skill'
  // | 'tool'
  // | 'observe'
  // | 'final'
  // | 'guardrail'
  // | 'delegation';
  class RuntimeService {
    async run({ input, agentName, threadId, parentRunId }) {
      // 专员使用独立 trace，不读也不写用户会话。
      const child = Boolean(parentRunId);
      threadId = child
        ? app.services.ai.thread.createThreadId()
        : app.services.ai.thread.ensureThreadId(threadId);
      // interface Step {
      //   type: StepType;
      //   iteration: number;
      //   agent?: string;
      //   childRunId?: string;
      //   steps?: Step[];
      //   [key: string]: unknown;
      // }
      const runId = app.services.ai.trace.createRun({
        input,
        agentName,
        threadId,
      });
      const steps = []; // 记录每一步的执行结果
      const userContent =
        typeof input === "string" ? input : JSON.stringify(input ?? {});
      const { safe, reason } = app.services.ai.guardrail.check(userContent);
      if (!safe) {
        return this.buildBlockResult({
          runId,
          steps,
          reason,
          threadId,
        });
      }
      const checkpoint = child
        ? null
        : app.services.ai.checkpoint.load(threadId);
      try {
        await app.services.ai.mcp.ensureTools();
      } catch (error) {
        console.error("MCP 连接失败", error.message);
      }
      const {
        prompt,
        tools,
        checkpoint: prepared,
      } = await this.buildContext({
        input,
        agentName,
        checkpoint,
        parentRunId,
        runId,
      });
      try {
        const result = await this.runGraph({
          prompt,
          tools,
          steps,
          runId,
          agentName,
        });
        app.services.ai.trace.finalizeRun(runId, result);
        if (!child) {
          await this.persistTurn({
            threadId,
            checkpoint: prepared,
            input,
            output: result,
            steps,
            runId,
          });
        }
        return { output: result, steps, runId, threadId };
      } catch (error) {
        console.error("RuntimeService run error:", error);
        throw error;
      }
    }

    async runStream({ input, agentName, threadId }, emit) {
      threadId = app.services.ai.thread.ensureThreadId(threadId);
      const runId = app.services.ai.trace.createRun({
        input,
        agentName,
        threadId,
      });
      const steps = [];
      const userContent =
        typeof input === "string" ? input : JSON.stringify(input ?? {});
      const { safe, reason } = app.services.ai.guardrail.check(userContent);
      if (!safe) {
        const blocked = this.buildBlockResult({
          runId,
          steps,
          reason,
          threadId,
        });
        emit({ event: "done", data: blocked });
        return blocked;
      }
      const checkpoint = app.services.ai.checkpoint.load(threadId);
      try {
        await app.services.ai.mcp.ensureTools();
      } catch (error) {
        console.error("MCP 连接失败", error.message);
      }
      const {
        prompt,
        tools,
        checkpoint: prepared,
      } = await this.buildContext({
        input,
        agentName,
        checkpoint,
        runId,
      });
      try {
        const result = await this.runGraph({
          prompt,
          tools,
          steps,
          runId,
          agentName,
          emit,
        });
        app.services.ai.trace.finalizeRun(runId, result);
        await this.persistTurn({
          threadId,
          checkpoint: prepared,
          input,
          output: result,
          steps,
          runId,
        });
        const payload = { output: result, steps, runId, threadId };
        emit({ event: "done", data: payload });
        return payload;
      } catch (error) {
        console.error("RuntimeService runStream error:", error);
        throw error;
      }
    }

    async runGraph(context) {
      const { prompt, tools, steps, runId, configModelName, agentName, emit } =
        context;
      //大模型配置
      const modelConfig =
        app.config.ai.llm[configModelName || app.config.ai.llm.default];

      const { apiKey, apiUrl, model } = modelConfig;

      //runtime agent loop配置
      const { maxIterations = MAX_TURNS } = app.config.ai.runtime;

      //传给LLM的Tools
      const toolsLLM =
        tools?.map(({ execute, source, ...rest }) => ({ ...rest })) || [];

      //LLM请求体
      let bodyJson = {
        model,
        input: prompt,
        tools: toolsLLM,
        reasoning: { effort: "medium" },
      };
      const executeMap = new Map();
      tools.forEach((tool) => {
        executeMap.set(tool.name, tool);
      });
      let isDone = false;
      try {
        for (let turn = 0; turn < maxIterations; turn++) {
          // agent loop: plan，调用模型生成本轮计划（直接回复或工具调用）
          const response = await app.services.ai.llm.chat({
            apiUrl,
            apiKey,
            bodyJson,
            stream: Boolean(emit),
          });

          const data = emit
            ? await this.readLLMStream(response, emit)
            : await response.json();
          // 5. 获取LLM返回的工具调用列表
          const toolCalls =
            data.output?.filter((item) => item.type === "function_call") || [];

          const hasToolCalls = toolCalls?.length > 0;

          const output =
            data.output?.find((item) => item.type === "message")?.content?.[0]
              ?.text ?? "";

          // 6. 如果没有工具调用，则直接返回最终答案，并记录final step
          if (!hasToolCalls) {
            isDone = true;
            this.recordStep(steps, runId, {
              type: STEP_TYPE.FINAL,
              iteration: turn,
              output,
            });
            return output;
          }

          // 同一轮的多个工具同时执行。这些调用是一次回复里一起返回的，彼此还没看到对方的结果。
          const planned = toolCalls.map((call) => {
            const toolName = call.name;
            const actionType = this.resolveActionType(toolName, agentName);
            const isTool = actionType === STEP_TYPE.TOOL;
            const recordType = actionType
              ? STEP_TYPE[actionType.toUpperCase()]
              : STEP_TYPE.TOOL;
            let args;
            let invalidJson = false;
            try {
              args = JSON.parse(call.arguments || "{}");
            } catch (e) {
              invalidJson = true;
            }
            const registered =
              Boolean(actionType) &&
              typeof executeMap.get(toolName)?.execute === "function";
            const recordedArgs = invalidJson ? call.arguments : args;
            let error = null;
            if (!registered) {
              error = `未注册的工具：${toolName}`;
            } else if (invalidJson) {
              error = "工具参数不是合法 JSON";
            }
            this.recordStep(steps, runId, {
              type: STEP_TYPE.PLAN,
              iteration: turn,
              action: {
                type: recordType,
                name: toolName,
                args: recordedArgs,
              },
            });
            return {
              call,
              toolName,
              actionType,
              isTool,
              recordType,
              args: recordedArgs,
              error,
            };
          });
          const executed = await Promise.all(
            planned.map(async (item) => {
              if (item.error) {
                return { ...item, result: null };
              }
              let result,
                error = null;
              try {
                result = await executeMap
                  .get(item.toolName)
                  ?.execute?.(item.args);
              } catch (e) {
                error = e.message;
              }
              return { ...item, result, error };
            }),
          );
          const toolResults = [];
          for (const item of executed) {
            const childRunId =
              item.toolName === "delegate" && item.result && item.result.runId
                ? item.result.runId
                : undefined;
            this.recordStep(steps, runId, {
              type: item.recordType,
              iteration: turn,
              name: item.toolName,
              args: item.args,
              result: item.result,
              ...(childRunId ? { childRunId } : {}),
              ...(item.isTool && executeMap.get(item.toolName)?.source
                ? { source: executeMap.get(item.toolName).source }
                : {}),
              error: item.error,
            });

            const observation = JSON.stringify(
              item.error
                ? { ok: false, error: item.error }
                : { ok: true, result: item.result },
            );

            this.recordStep(steps, runId, {
              type: STEP_TYPE.OBSERVE,
              iteration: turn,
              observation,
            });

            toolResults.push({
              type: "function_call_output",
              call_id: item.call.call_id,
              output: observation,
            });
          }
          // agent loop: observe，观察工具结果并作为下一轮 plan 的输入
          // 7. 将工具执行结果作为下一轮的新输入
          // 官方推荐方式：使用 previous_response_id 延续对话，并传入 toolResults
          bodyJson = {
            ...bodyJson,
            input: toolResults, // 本轮的工具执行结果
            previous_response_id: data.id, // 延续上一轮对话
          };
        }
        if (!isDone) {
          const output = "Reached maximum iterations without a final answer.";
          this.recordStep(steps, runId, {
            type: STEP_TYPE.FINAL,
            iteration: maxIterations - 1,
            output,
          });
          return output;
        }
      } catch (error) {
        console.error("RuntimeService runGraph error:", error);
        throw error;
      }
    }

    async readLLMStream(response, emit) {
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`LLM stream failed: ${response.status} ${text}`);
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream")) {
        return response.json();
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = null;

      const consumeFrame = (frame) => {
        const data = frame
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (!data || data === "[DONE]") {
          return;
        }

        const event = JSON.parse(data);
        if (event.type === "response.output_text.delta" && event.delta) {
          emit({ event: "delta", data: { delta: event.delta } });
          return;
        }
        if (event.type === "response.completed" && event.response) {
          completed = event.response;
          return;
        }
        if (event.type === "response.failed") {
          const message = event.error && event.error.message;
          throw new Error(message || "LLM stream failed");
        }
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          buffer = buffer.replace(/\r\n/g, "\n");
          const frames = buffer.split("\n\n");
          buffer = frames.pop() || "";
          frames.forEach(consumeFrame);
        }
        buffer += decoder.decode();
        buffer = buffer.replace(/\r\n/g, "\n");
        if (buffer.trim()) {
          consumeFrame(buffer);
        }
      } catch (error) {
        await reader.cancel();
        throw error;
      }

      if (!completed) {
        throw new Error("LLM stream ended without a completed response");
      }
      return completed;
    }

    resolveActionType(name, agentName) {
      const agent = app.services.ai.agent.get(agentName);
      if (agent?.skills.includes(name)) {
        return "skill";
      }
      if (agent?.tools.includes(name)) {
        return "tool";
      }
      return null;
    }

    delegateTool(agent, parentRunId) {
      const workers = (
        Array.isArray(agent.workers) ? agent.workers : []
      ).filter((item) => item && item.name);
      if (!workers.length) return null;
      const catalog = workers
        .map((item) => `${item.name}：${item.description || item.name}`)
        .join("；");
      return {
        name: "delegate",
        description: `把任务交给专员。可选专员：${catalog}。一个 task 只写一件该专员能独立完成的活，专员看不到当前对话历史。有几件独立的活就调用几次。`,
        inputSchema: {
          type: "object",
          properties: {
            worker: {
              type: "string",
              enum: workers.map((item) => item.name),
              description: "专员名称",
            },
            task: {
              type: "string",
              description: "交给专员的完整任务",
            },
          },
          required: ["worker", "task"],
        },
        execute: async ({ worker, task }) => {
          const name = String(worker || "");
          if (!workers.some((item) => item.name === name)) {
            throw new Error(`未注册的专员：${name}`);
          }
          if (!app.services.ai.agent.get(name)) {
            throw new Error(`未注册的专员：${name}`);
          }
          const taskText =
            typeof task === "string" ? task : JSON.stringify(task ?? "");
          const child = await this.run({
            input: taskText,
            agentName: name,
            parentRunId,
          });
          return {
            worker: name,
            task: taskText,
            output: child.output,
            runId: child.runId,
          };
        },
      };
    }

    async buildContext({ input, agentName, checkpoint, parentRunId, runId }) {
      const agent = app.services.ai.agent.get(agentName);
      const skills =
        agent?.skills
          ?.map((name) => app.skills[name])
          ?.map(this.toLLMTool)
          ?.filter(Boolean) || [];
      const tools = [];
      for (const name of agent?.tools || []) {
        if (name === "delegate") {
          if (parentRunId) continue;
          const converted = this.toLLMTool(this.delegateTool(agent, runId));
          if (converted) tools.push(converted);
          continue;
        }
        const converted = this.toLLMTool(app.tools[name]);
        if (converted) tools.push(converted);
      }
      const userInput =
        typeof input === "string" ? input : JSON.stringify(input);
      const prepared = await this.ensureSummary(checkpoint);
      const summarizedCount = Number(prepared.summarizedCount) || 0;
      const historyMessages = app.services.ai.thread
        .selectRecent((prepared.messages || []).slice(summarizedCount))
        .recent.flatMap((message) =>
          app.services.ai.thread.toPromptMessages(message),
        );
      const prompt = [{ role: "system", content: agent.prompt }];
      if (prepared.summary) {
        prompt.push({
          role: "system",
          content: `此前对话摘要：\n${prepared.summary}`,
        });
      }
      prompt.push(...historyMessages, { role: "user", content: userInput });
      return { prompt, tools: tools.concat(skills), checkpoint: prepared };
    }

    toLLMTool(definition) {
      if (!definition?.name) return null;
      const inputSchema = definition && definition.inputSchema;
      const parameters =
        inputSchema &&
        typeof inputSchema === "object" &&
        !Array.isArray(inputSchema)
          ? { type: "object", ...inputSchema }
          : { type: "object", properties: {} };

      return {
        type: "function",
        name: definition.name,
        description: definition.description,
        parameters,
        execute: definition.execute,
        source: definition.source,
      };
    }

    buildBlockResult({ steps, runId, reason, threadId }) {
      this.recordStep(steps, runId, {
        type: STEP_TYPE.GUARDRAIL,
        iteration: 0,
        reason,
      });
      const output = reason ?? "Request blocked by guardrail.";
      app.services.ai.trace.finalizeRun(runId, output);
      return {
        runId,
        output,
        steps,
        threadId,
      };
    }

    async persistTurn({ threadId, checkpoint, input, output, steps, runId }) {
      const baseCheckpoint = {
        messages: [],
        summary: "",
        summarizedCount: 0,
        ...(checkpoint || {}),
        threadId,
      };
      const observations = (steps || [])
        .filter(
          (step) =>
            step.type === STEP_TYPE.TOOL || step.type === STEP_TYPE.SKILL,
        )
        .map((step) => ({
          name: step.name,
          args: step.args,
          ok: !step.error,
          result: step.error || step.result,
        }));
      const updatedCheckpoint = app.services.ai.thread.appendTurn(
        baseCheckpoint,
        input,
        output,
        observations,
        runId,
      );
      const prepared = await this.ensureSummary({
        ...updatedCheckpoint,
        threadId,
      });
      return app.services.ai.checkpoint.save(prepared);
    }

    // 装不进最近 8000 token 的旧轮压成摘要。已压过的消息记在 summarizedCount，下次只送新挤出去的部分。
    async ensureSummary(checkpoint) {
      const current = {
        messages: [],
        summary: "",
        summarizedCount: 0,
        ...(checkpoint || {}),
      };
      const summarizedCount = Number(current.summarizedCount) || 0;
      const pending = (current.messages || []).slice(summarizedCount);
      const { overflow } = app.services.ai.thread.selectRecent(pending);
      if (!overflow.length) return current;
      try {
        const summary = await this.summarizeHistory(current.summary, overflow);
        const next = {
          ...current,
          summary,
          summarizedCount: summarizedCount + overflow.length,
        };
        if (next.threadId) {
          await app.services.ai.checkpoint.save(next);
        }
        return next;
      } catch (error) {
        console.error("会话摘要失败", error.message);
        return current;
      }
    }

    async summarizeHistory(summary, overflow) {
      const memory = app.config.ai.store.memory;
      const modelConfig = app.config.ai.llm[app.config.ai.llm.default];
      const dialogue = overflow
        .map((message) => {
          const promptMessage = app.services.ai.thread.toPromptMessage(message);
          const speaker = promptMessage.role === "user" ? "用户" : "助手";
          const facts = app.services.ai.thread.formatObservations(message);
          const lines = [`${speaker}：${promptMessage.content}`];
          if (facts) lines.push(`工具记录：\n${facts}`);
          return lines.join("\n");
        })
        .join("\n\n");
      const response = await app.services.ai.llm.chat({
        apiUrl: modelConfig.apiUrl,
        apiKey: modelConfig.apiKey,
        bodyJson: {
          model: modelConfig.model,
          max_output_tokens: memory.summaryTokens || 1500,
          reasoning: { effort: "low" },
          input: [
            {
              role: "system",
              content:
                "把已有摘要和新挤出的对话合成一段。保留人名、公司、时间、docId。不要抄工具原文。",
            },
            {
              role: "user",
              content: `已有摘要：\n${summary || "（无）"}\n\n新挤出的对话：\n${dialogue}`,
            },
          ],
        },
      });
      const data = await response.json();
      if (!response.ok) {
        const detail =
          data?.error?.message || data?.message || `HTTP ${response.status}`;
        throw new Error(detail);
      }
      const text = data.output
        ?.find((item) => item.type === "message")
        ?.content?.[0]?.text?.trim();
      if (!text) throw new Error("摘要为空");
      return text;
    }

    recordStep(steps, runId, step) {
      const now = Date.now();
      const convertedStep = {
        ...step,
        startedAt: typeof step.startedAt === "number" ? step.startedAt : now,
        endedAt: now,
      };
      steps.push(convertedStep);
      app.services.ai.trace.addRunStep(runId, convertedStep);
      return convertedStep;
    }
  }
  return RuntimeService;
};
