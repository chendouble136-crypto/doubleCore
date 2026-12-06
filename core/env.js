function getEnv() {
  return process.env.NODE_ENV || 'locale';
}

function isLocal() {
  return getEnv() === 'locale';
}

function isBeta() {
  return getEnv() === 'beta';
}

function isProduction() {
  return getEnv() === 'prod';
}

module.exports = {
  getEnv,
  isLocal,
  isBeta,
  isProduction,
};
