/**
 * Настройка тестового окружения
 */

// Устанавливаем переменные окружения для тестов
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/auth/google/callback';

// Глобальные моки
jest.setTimeout(10000);

// Отключаем вывод логов во время тестов
console.log = jest.fn();
console.error = jest.fn();
console.warn = jest.fn();