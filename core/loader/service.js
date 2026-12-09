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

function collectServiceFiles(dir, files, nested) {
  fs.readdirSync(dir).forEach((file) => {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      if (nested) {
        collectServiceFiles(filePath, files, true);
      }
      return;
    }
    if (path.extname(file) === ".js") {
      files.push(filePath);
    }
  });
}

function createService(exported, app) {
  if (typeof exported !== "function") {
    return null;
  }

  if (!exported.prototype) {
    const Service = exported(app);
    if (typeof Service === "function") {
      return new Service(app);
    }
    return Service;
  }

  return new exported(app);
}

function assignService(services, segments, service) {
  let current = services;
  segments.forEach((segment, index) => {
    if (index === segments.length - 1) {
      current[segment] = service;
      return;
    }
    if (!current[segment] || typeof current[segment] !== "object") {
      current[segment] = {};
    }
    current = current[segment];
  });
}

function mountServices(app, services, serviceDir, nested) {
  if (!fs.existsSync(serviceDir)) {
    return;
  }

  const files = [];
  collectServiceFiles(serviceDir, files, nested);
  files.forEach((filePath) => {
    const relativeName = path
      .relative(serviceDir, filePath)
      .replace(/\.js$/, "");
    const segments = relativeName.split(path.sep);
    const fileName = toCamelCase(segments.pop());
    const service = createService(require(filePath), app);
    if (service == null) {
      return;
    }
    assignService(services, segments.concat(fileName), service);
  });
}

function loadService(app) {
  const services = {};
  const frameworkServiceDir = path.join(__dirname, "../../app/services");
  const businessServiceDir = path.join(app.businessDir, "services");

  mountServices(app, services, frameworkServiceDir, true);
  if (path.resolve(frameworkServiceDir) !== path.resolve(businessServiceDir)) {
    mountServices(app, services, businessServiceDir, true);
  }

  app.services = services;
}

module.exports = loadService;
