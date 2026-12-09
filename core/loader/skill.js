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

function resolveExport(exported, app) {
  if (typeof exported === "function") {
    exported = exported(app);
  }

  if (!exported || typeof exported !== "object" || Array.isArray(exported)) {
    return null;
  }

  return exported;
}

function loadSkill(app) {
  const skills = {};
  const skillDir = path.join(app.businessDir, "ai/skills");

  if (fs.existsSync(skillDir)) {
    fs.readdirSync(skillDir).forEach((file) => {
      const filePath = path.join(skillDir, file);
      if (fs.statSync(filePath).isDirectory() || path.extname(file) !== ".js") {
        return;
      }

      const config = resolveExport(require(filePath), app);
      if (!config) {
        return;
      }

      const name = path.basename(file, ".js");
      skills[name] = config;
    });
  }

  app.skills = skills;
}

module.exports = loadSkill;
