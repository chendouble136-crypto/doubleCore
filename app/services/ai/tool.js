const BaseService = require("../base");

module.exports = (app) =>
  class ToolService extends BaseService(app) {
    get(name) {
      return app.tools[name];
    }

    getList() {
      return Object.values(app.tools);
    }
  };
