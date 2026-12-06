module.exports = (app, router) => {
  router.get(/^(?!\/?api).+$/, app.controllers.view.renderPage);
};