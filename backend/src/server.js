const app = require('./app');
const { createServer } = require('http');
const { initWebSocket } = require('./websocket/ws.server');
const { initMatchJobs } = require('./jobs/match.jobs');
const { createLogger } = require('./utils/logger');
const { verifyMailConnectionOptional } = require('./utils/mailer');

const logger = createLogger('Server');
const PORT = process.env.PORT || 3000;
const server = createServer(app);

// Инициализация WebSocket сервера
initWebSocket(server);

// Инициализация cron-задач
initMatchJobs();

// Обработка необработанных ошибок
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', {
    message: error.message,
    stack: error.stack,
  });
  // Не завершаем процесс, продолжаем работу
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection', {
    reason: reason?.message || reason,
    stack: reason?.stack,
  });
});

server.listen(PORT, async () => {
  logger.info(`Server running on port ${PORT}`, {
    environment: process.env.NODE_ENV || 'development',
    port: PORT,
  });
  await verifyMailConnectionOptional();
});

module.exports = server;
