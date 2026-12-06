const fs = require("fs");
const path = require("path");

function loadRouterSchema(app) {
  const routerSchemaDir = path.join(app.businessDir, "router-schema");
  let routerSchemas = {};

  if (fs.existsSync(routerSchemaDir)) {
    fs.readdirSync(routerSchemaDir).forEach((file) => {
      const filePath = path.join(routerSchemaDir, file);
      if (fs.statSync(filePath).isDirectory() || path.extname(file) !== ".js") {
        return;
      }
      routerSchemas = { ...routerSchemas, ...require(filePath) };
    });
  }

  app.routerSchemas = routerSchemas;
}

module.exports = loadRouterSchema;
