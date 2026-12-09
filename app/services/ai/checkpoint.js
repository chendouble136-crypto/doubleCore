const fs = require("fs");
const path = require("path");

module.exports = (app) => {
  class CheckpointService {
    constructor() {
      const dirPath = path.join(app.baseDir, app.config.ai.store.memory.path);
      this.dirPath = dirPath;
      fs.mkdirSync(dirPath, { recursive: true });
    }

    load(threadId) {
      const filePath = path.join(this.dirPath, `${threadId}.json`);
      try {
        const data = fs.readFileSync(filePath, "utf8");
        return JSON.parse(data);
      } catch (error) {
        if (error.code === "ENOENT") {
          console.log("Checkpoint not found");
          return null;
        }
        console.error("Error loading checkpoint:", error);
        throw error;
      }
    }

    save(checkpoint) {
      const filePath = path.join(this.dirPath, `${checkpoint.threadId}.json`);
      fs.writeFileSync(filePath, JSON.stringify(checkpoint, null, 2));
    }
  }
  return CheckpointService;
};
