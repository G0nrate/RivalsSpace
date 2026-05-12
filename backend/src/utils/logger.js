/**
 * Утилита для структурированного логирования.
 * Обеспечивает консистентный формат логов и уровни логирования.
 */

const LOG_LEVELS = {
  ERROR: 0,
  WARN: 1,
  INFO: 2,
  DEBUG: 3,
};

const currentLogLevel = process.env.LOG_LEVEL || 'INFO';

/**
 * Форматирует сообщение лога с метаданными.
 * @param {string} level - Уровень логирования
 * @param {string} message - Сообщение
 * @param {object} meta - Дополнительные метаданные
 * @returns {string} Отформатированное сообщение
 */
function formatLog(level, message, meta = {}) {
  const timestamp = new Date().toISOString();
  const metaStr = Object.keys(meta).length > 0 
    ? ` ${JSON.stringify(meta)}` 
    : '';
  
  return `[${timestamp}] [${level}] ${message}${metaStr}`;
}

/**
 * Логирует сообщение с уровнем ERROR.
 * @param {string} message - Сообщение
 * @param {object} meta - Дополнительные метаданные
 */
function error(message, meta = {}) {
  if (LOG_LEVELS[currentLogLevel] >= LOG_LEVELS.ERROR) {
    console.error(formatLog('ERROR', message, meta));
  }
}

/**
 * Логирует сообщение с уровнем WARN.
 * @param {string} message - Сообщение
 * @param {object} meta - Дополнительные метаданные
 */
function warn(message, meta = {}) {
  if (LOG_LEVELS[currentLogLevel] >= LOG_LEVELS.WARN) {
    console.warn(formatLog('WARN', message, meta));
  }
}

/**
 * Логирует сообщение с уровнем INFO.
 * @param {string} message - Сообщение
 * @param {object} meta - Дополнительные метаданные
 */
function info(message, meta = {}) {
  if (LOG_LEVELS[currentLogLevel] >= LOG_LEVELS.INFO) {
    console.log(formatLog('INFO', message, meta));
  }
}

/**
 * Логирует сообщение с уровнем DEBUG.
 * @param {string} message - Сообщение
 * @param {object} meta - Дополнительные метаданные
 */
function debug(message, meta = {}) {
  if (LOG_LEVELS[currentLogLevel] >= LOG_LEVELS.DEBUG) {
    console.debug(formatLog('DEBUG', message, meta));
  }
}

/**
 * Создает логгер для конкретного модуля.
 * @param {string} moduleName - Имя модуля
 * @returns {object} Логгер с методами error, warn, info, debug
 */
function createLogger(moduleName) {
  return {
    error: (message, meta = {}) => error(`[${moduleName}] ${message}`, meta),
    warn: (message, meta = {}) => warn(`[${moduleName}] ${message}`, meta),
    info: (message, meta = {}) => info(`[${moduleName}] ${message}`, meta),
    debug: (message, meta = {}) => debug(`[${moduleName}] ${message}`, meta),
  };
}

module.exports = {
  error,
  warn,
  info,
  debug,
  createLogger,
  LOG_LEVELS,
};