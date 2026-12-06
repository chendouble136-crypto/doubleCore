const log4js = require("log4js");

module.exports = (app) => {
  if (app.env === "locale") {
    return console;
  }

  log4js.configure({
    appenders: {
      out: { type: "stdout" },
      dateFile: {
        type: "dateFile",
        filename: "./logs/application.log",
        pattern: ".yyyy-MM-dd",
      },
    },
    categories: {
      default: {
        appenders: ["out", "file"],
        level: "info",
      },
    },
  });

  return log4js.getLogger();
};
