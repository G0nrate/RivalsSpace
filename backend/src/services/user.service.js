/**
 * Сервис управления профилем пользователя.
 * Отвечает за получение/обновление профиля, загрузку аватара и заявки на роль организатора.
 */
const { z } = require('zod');
const prisma = require('../utils/prisma');
const { uploadImage } = require('../utils/cloudinary');
const { AppError } = require('../middleware/error.middleware');

// --- Zod-схема для обновления профиля ---
const updateProfileSchema = z.object({
  nickname: z
    .string()
    .min(3, 'Никнейм должен содержать минимум 3 символа')
    .max(30, 'Никнейм должен содержать максимум 30 символов')
    .regex(/^[a-zA-Z0-9-]+$/, 'Никнейм может содержать только буквы, цифры и дефис')
    .optional(),
  fullName: z
    .string()
    .min(1, 'Имя не может быть пустым')
    .max(100, 'Имя должно содержать максимум 100 символов')
    .optional(),
  age: z
    .number()
    .int()
    .min(10, 'Возраст должен быть не менее 10 лет')
    .max(100, 'Возраст должен быть не более 100 лет')
    .nullable()
    .optional(),
  position: z
    .enum(['GOALKEEPER', 'DEFENDER', 'MIDFIELDER', 'FORWARD'])
    .nullable()
    .optional(),
  cityId: z.string().nullable().optional(),
});

/**
 * Получает профиль пользователя вместе со статистикой и городом.
 * @param {string} userId - ID пользователя
 * @returns {Promise<object>} Профиль пользователя
 */
async function getProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      playerStats: true,
      city: true,
    },
  });

  if (!user) {
    throw new AppError('Пользователь не найден', 'NOT_FOUND');
  }

  return user;
}

/**
 * Обновляет профиль пользователя с zod-валидацией.
 * Проверяет уникальность никнейма при его изменении.
 * @param {string} userId - ID пользователя
 * @param {object} data - Данные для обновления
 * @returns {Promise<object>} Обновлённый профиль
 */
async function updateProfile(userId, data) {
  // Валидация входных данных
  const parsed = updateProfileSchema.safeParse(data);
  if (!parsed.success) {
    const message = parsed.error.errors.map((e) => e.message).join('; ');
    throw new AppError(message, 'VALIDATION_ERROR');
  }

  const validData = parsed.data;

  // Проверка уникальности никнейма
  if (validData.nickname) {
    const existing = await prisma.user.findUnique({
      where: { nickname: validData.nickname },
    });
    if (existing && existing.id !== userId) {
      throw new AppError('Никнейм уже занят', 'VALIDATION_ERROR');
    }
  }

  // Проверка существования города
  if (validData.cityId) {
    const city = await prisma.city.findUnique({ where: { id: validData.cityId } });
    if (!city) {
      throw new AppError('Город не найден', 'NOT_FOUND');
    }
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: validData,
    include: {
      playerStats: true,
      city: true,
    },
  });

  return user;
}

/**
 * Загружает аватар пользователя в Cloudinary и обновляет avatarUrl.
 * @param {string} userId - ID пользователя
 * @param {string} fileData - base64 строка или URL изображения
 * @returns {Promise<object>} Обновлённый профиль с новым avatarUrl
 */
async function uploadAvatar(userId, fileData) {
  if (!fileData) {
    throw new AppError('Данные изображения обязательны', 'VALIDATION_ERROR');
  }

  const avatarUrl = await uploadImage(fileData, 'avatars');

  const user = await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl },
    include: {
      playerStats: true,
      city: true,
    },
  });

  return user;
}

/**
 * Создаёт заявку на роль организатора.
 * Проверяет, что пользователь ещё не организатор и нет активной заявки.
 * @param {string} userId - ID пользователя
 * @returns {Promise<object>} Созданная заявка
 */
async function requestOrganizerRole(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('Пользователь не найден', 'NOT_FOUND');
  }

  if (user.isOrganizer) {
    throw new AppError('Вы уже являетесь организатором', 'VALIDATION_ERROR');
  }

  // Проверяем наличие активной (PENDING) заявки
  const pendingRequest = await prisma.organizerRequest.findFirst({
    where: { userId, status: 'PENDING' },
  });

  if (pendingRequest) {
    throw new AppError('У вас уже есть активная заявка на рассмотрении', 'VALIDATION_ERROR');
  }

  const request = await prisma.organizerRequest.create({
    data: { userId },
  });

  return request;
}

/**
 * Возвращает публичный профиль пользователя (без баланса и email).
 * @param {string} userId - ID пользователя
 * @returns {Promise<object>} Публичный профиль
 */
async function getPublicProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      nickname: true,
      fullName: true,
      age: true,
      position: true,
      avatarUrl: true,
      rating: true,
      isOrganizer: true,
      createdAt: true,
      city: true,
      playerStats: true,
      reputation: {
        select: { xp: true, level: true, streakDays: true },
      },
    },
  });

  if (!user) {
    throw new AppError('Пользователь не найден', 'NOT_FOUND');
  }

  return user;
}

/**
 * Смена пароля. Требует текущий пароль для подтверждения.
 */
async function changePassword(userId, { currentPassword, newPassword }) {
  const bcrypt = require('bcryptjs');

  if (!newPassword || newPassword.length < 6) {
    throw new AppError('Новый пароль минимум 6 символов', 'VALIDATION_ERROR');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('Пользователь не найден', 'NOT_FOUND');

  // Если у пользователя есть пароль — проверяем текущий
  if (user.passwordHash) {
    if (!currentPassword) throw new AppError('Введите текущий пароль', 'VALIDATION_ERROR');
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) throw new AppError('Неверный текущий пароль', 'VALIDATION_ERROR');
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });

  return { message: 'Пароль изменён' };
}

/**
 * Смена email. Проверяет уникальность нового email.
 */
async function changeEmail(userId, { newEmail, password }) {
  const bcrypt = require('bcryptjs');

  if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
    throw new AppError('Некорректный email', 'VALIDATION_ERROR');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('Пользователь не найден', 'NOT_FOUND');

  // Если есть пароль — требуем подтверждение
  if (user.passwordHash) {
    if (!password) throw new AppError('Введите пароль для подтверждения', 'VALIDATION_ERROR');
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new AppError('Неверный пароль', 'VALIDATION_ERROR');
  }

  const existing = await prisma.user.findUnique({ where: { email: newEmail } });
  if (existing && existing.id !== userId) throw new AppError('Email уже занят', 'VALIDATION_ERROR');

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { email: newEmail },
    include: { playerStats: true, city: true },
  });

  return updated;
}

/**
 * Данные дашборда пользователя: мои команды, турниры и матчи.
 */
async function getDashboardData(userId) {
  const teams = await prisma.team.findMany({
    where: {
      OR: [
        { captainId: userId },
        { members: { some: { userId } } },
      ],
    },
    include: {
      city: true,
      _count: { select: { members: true } },
    },
    orderBy: { name: 'asc' },
  });

  const teamIds = teams.map((t) => t.id);

  const tournamentWhere = {
    OR: [
      { organizerId: userId },
      ...(teamIds.length ? [{ participants: { some: { teamId: { in: teamIds } } } }] : []),
    ],
  };

  const matchInclude = {
    city: true,
    result: true,
    tournamentMatch: {
      include: {
        tournament: {
          select: {
            id: true,
            name: true,
            tournamentFormat: true,
          },
        },
      },
    },
  };

  const matchWhere = {
    OR: [
      { participants: { some: { userId } } },
      ...(teamIds.length
        ? [
            { participants: { some: { teamId: { in: teamIds } } } },
            {
              tournamentMatch: {
                OR: [
                  { homeTeamId: { in: teamIds } },
                  { awayTeamId: { in: teamIds } },
                ],
              },
            },
          ]
        : []),
      { organizerId: userId },
    ],
  };

  const [tournaments, tournamentTotal, matches, matchTotal] = await Promise.all([
    prisma.tournament.findMany({
      where: tournamentWhere,
      include: {
        city: true,
        _count: { select: { participants: true, matches: true } },
      },
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      take: 30,
    }),
    prisma.tournament.count({ where: tournamentWhere }),
    prisma.match.findMany({
      where: matchWhere,
      include: matchInclude,
      orderBy: { dateTime: 'desc' },
      take: 50,
    }),
    prisma.match.count({ where: matchWhere }),
  ]);

  return {
    teams,
    tournaments,
    matches,
    counts: {
      teams: teams.length,
      tournaments: tournamentTotal,
      matches: matchTotal,
    },
  };
}

module.exports = {
  getProfile,
  updateProfile,
  uploadAvatar,
  requestOrganizerRole,
  getPublicProfile,
  changePassword,
  changeEmail,
  getDashboardData,
};
