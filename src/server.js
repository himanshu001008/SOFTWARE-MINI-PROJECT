import { createPulseLabApp } from './app.js';

const app = createPulseLabApp();
const { server, config, logger } = app;

server.listen(config.port, config.host, () => {
  logger.info('PulseLab server listening', {
    url: `http://${config.host}:${config.port}`,
    env: config.nodeEnv,
  });
});

async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully`);
  await app.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
