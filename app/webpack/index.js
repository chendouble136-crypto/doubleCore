function isProd(options) {
  const env = String(options.env || options.mode || "dev").toLowerCase();
  return env === "prod" || env === "production";
}

function frontendBuild(options = {}) {
  const runner = isProd(options) ? require("./prod") : require("./dev");
  return Promise.resolve(runner(options));
}

module.exports = frontendBuild;
