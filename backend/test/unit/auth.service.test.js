/**
 * Автоматизированные тесты для сервиса аутентификации
 */

// Мокаем зависимости
jest.mock('jsonwebtoken', () => ({
  sign: jest.fn(),
  verify: jest.fn(),
}));

jest.mock('bcryptjs', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

jest.mock('axios', () => ({
  post: jest.fn(),
  get: jest.fn(),
}));

jest.mock('../../src/utils/prisma', () => ({
  user: {
    findUnique: jest.fn(),
    create: jest.fn(),
    count: jest.fn(),
  },
}));

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const axios = require('axios');
const prisma = require('../../src/utils/prisma');
const { 
  generateTokens, 
  verifyToken, 
  refreshAccessToken,
  register,
  login 
} = require('../../src/services/auth.service');
const { AppError } = require('../../src/middleware/error.middleware');

describe('Auth Service - Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = 'test-secret';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
  });

  describe('1. generateTokens', () => {
    test('Генерация корректного JWT', () => {
      const mockAccessToken = 'mock-access-token';
      const mockRefreshToken = 'mock-refresh-token';
      
      jwt.sign
        .mockReturnValueOnce(mockAccessToken)
        .mockReturnValueOnce(mockRefreshToken);

      const result = generateTokens('user-123');

      expect(jwt.sign).toHaveBeenCalledTimes(2);
      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 'user-123' },
        'test-secret',
        { expiresIn: '1h' }
      );
      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 'user-123' },
        'test-refresh-secret',
        { expiresIn: '7d' }
      );
      expect(result).toEqual({
        accessToken: mockAccessToken,
        refreshToken: mockRefreshToken,
      });
    });
  });

  describe('2. verifyToken', () => {
    test('Верификация валидного токена', () => {
      const mockPayload = { userId: 'user-123' };
      jwt.verify.mockReturnValue(mockPayload);

      const result = verifyToken('valid-token');

      expect(jwt.verify).toHaveBeenCalledWith('valid-token', 'test-secret');
      expect(result).toEqual(mockPayload);
    });

    test('Обработка невалидного токена', () => {
      jwt.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      expect(() => verifyToken('invalid-token')).toThrow(AppError);
      expect(() => verifyToken('invalid-token')).toThrow('Недействительный или истёкший токен');
    });

    test('Обработка истёкшего токена', () => {
      jwt.verify.mockImplementation(() => {
        throw new Error('Token expired');
      });

      expect(() => verifyToken('expired-token')).toThrow(AppError);
      expect(() => verifyToken('expired-token')).toThrow('Недействительный или истёкший токен');
    });
  });

  describe('3. refreshAccessToken', () => {
    test('Ошибка при невалидном refresh токене', async () => {
      jwt.verify.mockImplementation(() => {
        throw new Error('Invalid refresh token');
      });

      await expect(refreshAccessToken('invalid-refresh-token')).rejects.toThrow(AppError);
      await expect(refreshAccessToken('invalid-refresh-token')).rejects.toThrow('Недействительный refresh токен');
    });

    test('Ошибка при заблокированном пользователе', async () => {
      const mockPayload = { userId: 'user-123' };
      const mockUser = { id: 'user-123', isBlocked: true };

      jwt.verify.mockReturnValue(mockPayload);
      prisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(refreshAccessToken('valid-refresh-token')).rejects.toThrow(AppError);
      await expect(refreshAccessToken('valid-refresh-token')).rejects.toThrow('Аккаунт заблокирован');
    });

    test('Ошибка при отсутствии пользователя', async () => {
      const mockPayload = { userId: 'user-123' };

      jwt.verify.mockReturnValue(mockPayload);
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(refreshAccessToken('valid-refresh-token')).rejects.toThrow(AppError);
      await expect(refreshAccessToken('valid-refresh-token')).rejects.toThrow('Пользователь не найден');
    });
  });

  describe('4. register', () => {
    test('Ошибка при занятом email', async () => {
      const userData = {
        email: 'existing@example.com',
        password: 'password123',
        nickname: 'newuser',
        fullName: 'New User'
      };

      prisma.user.findUnique.mockResolvedValue({ id: 'existing-user' }); // email занят

      await expect(register(userData)).rejects.toThrow(AppError);
      await expect(register(userData)).rejects.toThrow('Email уже занят');
    });


  });

  describe('5. login', () => {
    test('Ошибка при неверном пароле', async () => {
      const loginData = {
        email: 'test@example.com',
        password: 'wrongpassword'
      };

      const mockUser = {
        id: 'user-123',
        email: loginData.email,
        passwordHash: 'hashed-password',
        isBlocked: false,
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(false);

      await expect(login(loginData)).rejects.toThrow(AppError);
      await expect(login(loginData)).rejects.toThrow('Неверный email или пароль');
    });

    test('Ошибка при неверном email', async () => {
      const loginData = {
        email: 'nonexistent@example.com',
        password: 'password123'
      };

      prisma.user.findUnique.mockResolvedValue(null);

      await expect(login(loginData)).rejects.toThrow(AppError);
      await expect(login(loginData)).rejects.toThrow('Неверный email или пароль');
    });

    test('Блокировка забаненного пользователя', async () => {
      const loginData = {
        email: 'banned@example.com',
        password: 'password123'
      };

      const mockUser = {
        id: 'user-123',
        email: loginData.email,
        passwordHash: 'hashed-password',
        isBlocked: true,
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(true);

      await expect(login(loginData)).rejects.toThrow(AppError);
      await expect(login(loginData)).rejects.toThrow('Аккаунт заблокирован');
    });
  });
});