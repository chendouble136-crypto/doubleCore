const BaseService = require("../base");

module.exports = (app) =>
  class SkillService extends BaseService(app) {
    get(name) {
      return app.skills[name];
    }

    getList() {
      return Object.values(app.skills);
    }
  };
