const fs = require('fs');
const path = require('path');

function toCamelCase(name) {
  if (name.indexOf('-') === -1) {
    return name;
  }

  return name.split('-').filter((part) => part.length > 0).map((part, index) => {
    if (index === 0) {
      return part;
    }
    return part.charAt(0).toUpperCase() + part.slice(1);
  }).join('');
}

function collectMiddlewareFiles(dir, files) {
  fs.readdirSync(dir).forEach((file) => {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      collectMiddlewareFiles(filePath, files);
      return;
    }
    if (path.extname(file) === '.js') {
      files.push(filePath);
    }
  });
}

function assignMiddleware(middlewares, segments, middleware) {
  let current = middlewares;
  segments.forEach((segment, index) => {
    if (index === segments.length - 1) {
      current[segment] = middleware;
      return;
    }
    if (!current[segment] || typeof current[segment] !== 'object') {
      current[segment] = {};
    }
    current = current[segment];
  });
}

function loadMiddleware(app) {
  const middlewareDir = path.join(app.businessDir, 'middlewares');
  const middlewares = {};

  if (fs.existsSync(middlewareDir)) {
    const files = [];
    collectMiddlewareFiles(middlewareDir, files);
    files.forEach((filePath) => {
      const relativeName = path.relative(middlewareDir, filePath).replace(/\.js$/, '');
      const segments = relativeName.split(path.sep);
      const fileName = toCamelCase(segments.pop());
      const createMiddleware = require(filePath);
      assignMiddleware(middlewares, segments.concat(fileName), createMiddleware(app));
    });
  }
  app.middlewares = middlewares;
}

module.exports = loadMiddleware;
