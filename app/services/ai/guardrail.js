function toRegExp(pattern) {
  if (pattern instanceof RegExp) {
    return new RegExp(pattern.source, pattern.flags);
  }
  if (typeof pattern !== "string" || pattern.length === 0) {
    return null;
  }
  try {
    return new RegExp(pattern);
  } catch (error) {
    return null;
  }
}

module.exports = (app) => {
  class GuardrailService {
    check(input) {
      //业务项目未配置guardrail时，认为输入是安全的
      const guardrail = app.config && app.config.ai && app.config.ai.guardrail;
      if (
        !guardrail ||
        typeof guardrail !== "object" ||
        Array.isArray(guardrail)
      ) {
        return {
          safe: true,
          reason: "",
        };
      }

      const text = typeof input === "string" ? input : "";
      const keywords = Array.isArray(guardrail.blockedKeywords)
        ? guardrail.blockedKeywords
        : [];
      const patterns = Array.isArray(guardrail.blockedPatterns)
        ? guardrail.blockedPatterns
        : [];

      for (const keyword of keywords) {
        if (typeof keyword !== "string" || keyword.length === 0) {
          continue;
        }
        if (text.includes(keyword)) {
          return {
            safe: false,
            reason: `输入包含敏感词「${keyword}」`,
          };
        }
      }

      for (const pattern of patterns) {
        const regexp = toRegExp(pattern);
        if (!regexp) {
          continue;
        }
        const matched = text.match(regexp);
        if (matched) {
          return {
            safe: false,
            reason: `输入命中敏感规则 ${regexp}，匹配内容「${matched[0]}」`,
          };
        }
      }

      return {
        safe: true,
        reason: "",
      };
    }
  }
  return GuardrailService;
};
