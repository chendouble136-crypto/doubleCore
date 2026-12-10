module.exports = (app) => {
  class LLMService {
    async chat(context) {
      const { apiUrl, apiKey, bodyJson, stream = false } = context;
      try {
        const result = await fetch(apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(stream ? { ...bodyJson, stream: true } : bodyJson),
        });
        return result;
      } catch (error) {
        console.error("LLMService chat error:", error);
        throw error;
      }
    }
  }
  return LLMService;
};
