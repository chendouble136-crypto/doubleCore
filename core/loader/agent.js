const fs = require("fs");
const path = require("path");

// function toCamelCase(name) {
//   if (name.indexOf('-') === -1) {
//     return name;
//   }

//   return name.split('-').filter((part) => part.length > 0).map((part, index) => {
//     if (index === 0) {
//       return part;
//     }
//     return part.charAt(0).toUpperCase() + part.slice(1);
//   }).join('');
// }

function resolvePromptFile(promptFile, agentFilePath) {
  if (path.isAbsolute(promptFile)) {
    return promptFile;
  }
  return path.resolve(path.dirname(agentFilePath), promptFile);
}

function normalizeAgentConfig(config, agentFilePath) {
  const agent = { ...config };
  if (
    !Object.prototype.hasOwnProperty.call(agent, "prompt") &&
    agent.promptFile
  ) {
    agent.prompt = require(resolvePromptFile(agent.promptFile, agentFilePath));
  }
  delete agent.promptFile;
  return agent;
}

function loadAgent(app) {
  const agents = {};
  const agentDir = path.join(app.businessDir, "ai/agents");

  if (fs.existsSync(agentDir)) {
    fs.readdirSync(agentDir).forEach((file) => {
      const filePath = path.join(agentDir, file);
      if (fs.statSync(filePath).isDirectory() || path.extname(file) !== ".js") {
        return;
      }

      const exported = require(filePath);
      if (
        !exported ||
        typeof exported !== "object" ||
        Array.isArray(exported)
      ) {
        return;
      }

      const name = path.basename(file, ".js");
      agents[name] = normalizeAgentConfig(exported, filePath);
    });
  }

  app.agents = agents;
}

module.exports = loadAgent;
