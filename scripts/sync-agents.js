const fs = require("fs");
const path = require("path");

const packageRoot = path.resolve(__dirname, "..");
const source = path.join(packageRoot, "AGENTS.md");

function findHostRoot() {
  const init = process.env.INIT_CWD && path.resolve(process.env.INIT_CWD);
  if (init && init !== packageRoot) {
    return init;
  }
  const parent = path.dirname(packageRoot);
  if (path.basename(parent) === "node_modules") {
    return path.dirname(parent);
  }
  return null;
}

function syncAgents() {
  const hostRoot = findHostRoot();
  if (!hostRoot || !fs.existsSync(source)) {
    return;
  }
  const target = path.join(hostRoot, "AGENTS.md");
  let current = null;
  try {
    current = fs.lstatSync(target);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
  if (current) {
    fs.unlinkSync(target);
  }
  const link = path.relative(hostRoot, source);
  fs.symlinkSync(link, target);
  console.log(`已链接框架约束到 ${target}`);
}

syncAgents();
