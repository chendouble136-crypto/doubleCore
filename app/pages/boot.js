import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter, useRoutes } from "react-router-dom";
import { ConfigProvider } from "antd";
import configureStore from "../store";
import "antd/dist/reset.css";

const REACT_LAZY_TYPE = Symbol.for("react.lazy");

function isLazyComponent(component) {
  return Boolean(component && component.$$typeof === REACT_LAZY_TYPE);
}

function resolveLazyComponent(Component) {
  if (isLazyComponent(Component)) {
    return Component;
  }
  if (typeof Component !== "function") {
    return null;
  }

  const name = Component.displayName || Component.name;
  if (name && /^[A-Z]/.test(name)) {
    return null;
  }

  const resolved = Component();
  if (isLazyComponent(resolved)) {
    return resolved;
  }
  if (resolved && typeof resolved.then === "function") {
    return lazy(() =>
      resolved.then((module) =>
        module && module.default ? module : { default: module },
      ),
    );
  }

  return null;
}

function renderRouteComponent(Component) {
  const LazyComponent = resolveLazyComponent(Component);
  if (LazyComponent) {
    return (
      <Suspense fallback={null}>
        <LazyComponent />
      </Suspense>
    );
  }

  return <Component />;
}

function normalizeRoute(route) {
  const { component: Component, children, ...rest } = route;
  const normalized = { ...rest };

  if (!normalized.element && Component) {
    normalized.element = renderRouteComponent(Component);
  }
  if (children) {
    normalized.children = children.map(normalizeRoute);
  }

  return normalized;
}

function RegisteredRoutes({ routes }) {
  return useRoutes(routes);
}

function BootRoot({ App, routes, store }) {
  const page = (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ConfigProvider>
        {App ? (
          <App routes={routes}>
            <RegisteredRoutes routes={routes} />
          </App>
        ) : (
          <RegisteredRoutes routes={routes} />
        )}
      </ConfigProvider>
    </BrowserRouter>
  );

  if (!store) {
    return page;
  }

  return <Provider store={store}>{page}</Provider>;
}

export default function boot(App, config = {}) {
  const { routes = [], reducers } = config;
  const container = document.getElementById("root");
  const root = createRoot(container);

  const store = configureStore(reducers);
  root.render(
    <BootRoot App={App} routes={routes.map(normalizeRoute)} store={store} />,
  );

  return root;
}
