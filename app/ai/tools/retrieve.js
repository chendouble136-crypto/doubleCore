module.exports = (app) => {
  const ragConfig = app.config.ai.rag;
  const { name, description } = ragConfig.tool;
  const { topK: TOP_K } = ragConfig;
  return {
    name: name || "retrieve",
    description:
      description || "从私有知识库检索相关片段；回答必须引用返回的 docId",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query for the private knowledge base",
        },
        topK: {
          type: "number",
          description: "Search result limit for the private knowledge base",
        },
      },
      required: ["query"],
    },
    execute: async function (input) {
      // 不把 department 交给模型。模型填错部门时，会把默认知识库整个滤掉。
      const { query, topK = TOP_K } = input;
      const results = await app.services.ai.rag.search({
        input: query,
        topK,
      });
      return results;
    },
  };
};
