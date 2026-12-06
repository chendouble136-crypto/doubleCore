const { start } = require('./core/index');
const frontendBuild = require('./app/webpack');

function serverStart(options = {}) {
  start(options);
}

module.exports = {
  Controller: {
    Base: require('./app/controllers/base'),
  },
  Service: {
    Base: require('./app/services/base'),
  },
  serverStart,
  frontendBuild,
};