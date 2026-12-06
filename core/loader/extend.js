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

function loadExtendFiles(extendDir, extend, app) {
  if (!fs.existsSync(extendDir)) {
    return;
  }

  fs.readdirSync(extendDir).forEach((file) => {
    const filePath = path.join(extendDir, file);
    if (fs.statSync(filePath).isDirectory() || path.extname(file) !== '.js') {
      return;
    }

    const name = toCamelCase(path.basename(file, '.js'));
    extend[name] = require(filePath)(app);
  });
}

function loadExtend(app) {
  const extend = {};
  const frameworkExtendDir = path.join(__dirname, '../../app/extend');
  const businessExtendDir = path.join(app.businessDir, 'extend');

  loadExtendFiles(frameworkExtendDir, extend, app);
  loadExtendFiles(businessExtendDir, extend, app);
  app.extend = extend;
}

module.exports = loadExtend;
