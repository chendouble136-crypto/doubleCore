const path = require("path");
const fs = require("fs");

module.exports = (app) => {
  class FileTraceStore {
    constructor() {
      const dirPath = path.join(app.baseDir, app.config.ai.store.trace);
      this.dirPath = dirPath;
      fs.mkdirSync(dirPath, { recursive: true });
    }

    load(runId) {
      const filePath = path.join(this.dirPath, `${runId}.json`);
      const data = fs.readFileSync(filePath, "utf8");
      return JSON.parse(data);
    }

    loadAll() {
      return fs
        .readdirSync(this.dirPath)
        .filter((file) => path.extname(file) === ".json")
        .map((file) => {
          const filePath = path.join(this.dirPath, file);
          return JSON.parse(fs.readFileSync(filePath, "utf8"));
        });
    }

    save(run) {
      const filePath = path.join(this.dirPath, `${run.runId}.json`);
      fs.writeFileSync(filePath, JSON.stringify(run, null, 2));
    }
  }
  return FileTraceStore;
};
