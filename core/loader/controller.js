const fs = require("fs");
const path = require("path");

function toCamelCase(name) {
  if (name.indexOf("-") === -1) {
    return name;
  }

  return name
    .split("-")
    .filter((part) => part.length > 0)
    .map((part, index) => {
      if (index === 0) {
        return part;
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("");
}

function collectControllerFiles(dir, files, nested) {
  fs.readdirSync(dir).forEach((file) => {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      if (nested) {
        collectControllerFiles(filePath, files, true);
      }
      return;
    }
    if (path.extname(file) === ".js") {
      files.push(filePath);
    }
  });
}

function assignController(controllers, segments, controller) {
  let current = controllers;
  segments.forEach((segment, index) => {
    if (index === segments.length - 1) {
      current[segment] = controller;
      return;
    }
    if (!current[segment] || typeof current[segment] !== "object") {
      current[segment] = {};
    }
    current = current[segment];
  });
}

function mountControllers(app, controllers, controllerDir, nested) {
  if (!fs.existsSync(controllerDir)) {
    return;
  }

  const files = [];
  collectControllerFiles(controllerDir, files, nested);
  files.forEach((filePath) => {
    const relativeName = path
      .relative(controllerDir, filePath)
      .replace(/\.js$/, "");
    const segments = relativeName.split(path.sep);
    const fileName = toCamelCase(segments.pop());
    const controller = require(filePath);
    assignController(
      controllers,
      segments.concat(fileName),
      new (controller(app))(),
    );
  });
}

function loadController(app) {
  const controllers = {};
  const frameworkControllerDir = path.join(__dirname, "../../app/controllers");
  const businessControllerDir = path.join(app.businessDir, "controllers");

  mountControllers(app, controllers, frameworkControllerDir, true);
  if (
    path.resolve(frameworkControllerDir) !== path.resolve(businessControllerDir)
  ) {
    mountControllers(app, controllers, businessControllerDir, true);
  }
  app.controllers = controllers;
}

module.exports = loadController;
