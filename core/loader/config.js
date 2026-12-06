const fs = require('fs');
const path = require('path');

const configNameByEnv = {
  locale: 'local',
  beta: 'beta',
  prod: 'prod',
};

function loadConfig(app) {
  const configName = configNameByEnv[app.env];
  if (!configName) {
    console.log(`不支持的环境变量: ${app.env}，仅支持 locale、beta、prod`);
    return;
  }

  const configFile = path.join(app.baseDir, 'config', `config.${configName}.js`);

  if (!fs.existsSync(configFile)) {
    console.log(`未找到 ${app.env} 环境配置文件: ${configFile}`);
    return;
  }

  const businessConfig = require(configFile);
  if (!businessConfig || typeof businessConfig !== 'object') {
    return;
  }

  app.config = businessConfig;
}

module.exports = loadConfig;
