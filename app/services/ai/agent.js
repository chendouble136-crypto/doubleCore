const BaseService = require("../base");

module.exports = (app) =>
  class AgentService extends BaseService(app) {
    get(name) {
      return app.agents[name];
    }

    getList() {
      return Object.values(app.agents);
    }
  };
