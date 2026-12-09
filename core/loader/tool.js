const fs = require("fs");
const path = require("path");

// function toCamelCase(name) {
//   if (name.indexOf("-") === -1) {
//     return name;
//   }

//   return name
//     .split("-")
//     .filter((part) => part.length > 0)
//     .map((part, index) => {
//       if (index === 0) {
//         return part;
//       }
//       return part.charAt(0).toUpperCase() + part.slice(1);
//     })
//     .join("");
// }

function resolveExport(exported, app) {
  if (typeof exported === "function") {
    exported = exported(app);
  }

  if (!exported || typeof exported !== "object" || Array.isArray(exported)) {
    return null;
  }

  return exported;
}

function mountTools(app, tools, toolDir) {
  if (!fs.existsSync(toolDir)) {
    return;
  }

  fs.readdirSync(toolDir).forEach((file) => {
    const filePath = path.join(toolDir, file);
    if (fs.statSync(filePath).isDirectory() || path.extname(file) !== ".js") {
      return;
    }

    const config = resolveExport(require(filePath), app);
    if (!config) {
      return;
    }

    const name = path.basename(file, ".js");
    tools[name] = config;
  });
}

function loadTool(app) {
  const tools = {};
  const frameworkToolDir = path.join(__dirname, "../../app/ai/tools");
  const businessToolDir = path.join(app.businessDir, "ai/tools");

  mountTools(app, tools, frameworkToolDir);
  if (path.resolve(frameworkToolDir) !== path.resolve(businessToolDir)) {
    mountTools(app, tools, businessToolDir);
  }

  app.tools = tools;
}

module.exports = loadTool;
