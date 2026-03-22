const config = require('./config');
const db = require('./db');
const actual = require('./actual');
const { startWorker, stopWorker } = require('./worker');
const express = require('express');
const routes = require('./routes');

async function main() {
  console.log('Initializing database...');
  db.initDb();

  console.log('Connecting to Actual Budget...');
  await actual.initActual();

  const app = express();
  app.use(routes);

  const server = app.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });

  startWorker();

  async function shutdown() {
    console.log('Shutting down...');
    stopWorker();
    server.close();
    await actual.shutdown();
    process.exit(0);
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
