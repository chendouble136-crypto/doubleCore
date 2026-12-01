const Koa = require('koa');

const app = new Koa();
const port = Number(process.env.PORT) || 8080;
const host = process.env.HOST || '0.0.0.0';

app.use(async (ctx) => {
  ctx.body = 'ok';
});

try {
  const server = app.listen(port, host, () => {
    console.log(`Koa server started at http://${host}:${port}`);
  });

  server.on('error', (err) => {
    console.error('Failed to start Koa server:', err.message);
    process.exit(1);
  });
} catch (err) {
  console.error('Failed to start Koa server:', err.message);
  process.exit(1);
}
