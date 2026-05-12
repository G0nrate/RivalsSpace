/**
 * Сервис команд.
 * Создание команд, управление составом, приглашения.
 */
const { v4: uuidv4 } = require('uuid');
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');

/**
 * Создать новую команду.
 * Создатель автоматически добавляется как участник с ролью CAPTAIN.
 * @param {string} captainId - ID создателя (капитана)
 * @param {object} data - { name, logoUrl?, cityId? }
 * @returns {Promise<object>} Созданная команда с участниками
 */
async function createTeam(captainId, data) {
  const { name, logoUrl, cityId } = data;

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw new AppError('Название команды должно содержать минимум 2 символа', 'VALIDATION_ERROR');
  }

  // Создаём команду и сразу добавляем капитана как участника
  const team = await prisma.$transaction(async (tx) => {
    const created = await tx.team.create({
      data: {
        name: name.trim(),
        logoUrl: logoUrl || null,
        captainId,
        cityId: cityId || null,
      },
    });

    // Добавляем создателя как CAPTAIN в TeamMember
    await tx.teamMember.create({
      data: {
        teamId: created.id,
        userId: captainId,
        role: 'CAPTAIN',
      },
    });

    return created;
  });

  // Возвращаем команду с участниками
  return getTeam(team.id);
}

/**
 * Получить команду по ID.
 * Включает участников с данными пользователя и город.
 * @param {string} teamId - ID команды
 * @returns {Promise<object>} Команда с members и city
 */
async function getTeam(teamId) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      city: true,
      captain: {
        select: {
          id: true,
          nickname: true,
          avatarUrl: true,
          fullName: true,
        },
      },
      members: {
        include: {
          user: {
            select: {
              id: true,
              nickname: true,
              avatarUrl: true,
            },
          },
        },
      },
    },
  });

  if (!team) {
    throw new AppError('Команда не найдена', 'NOT_FOUND');
  }

  return team;
}

/**
 * Сгенерировать ссылку-приглашение для вступления в команду.
 * Доступно капитану, администратору или участнику команды.
 * @param {string} teamId - ID команды
 * @param {string} actorId - ID пользователя
 * @param {{ isAdmin?: boolean }} opts
 * @returns {Promise<{inviteUrl: string}>}
 */
async function generateInviteLink(teamId, actorId, opts = {}) {
  const { isAdmin = false } = opts;
  const team = await prisma.team.findUnique({ where: { id: teamId } });

  if (!team) {
    throw new AppError('Команда не найдена', 'NOT_FOUND');
  }

  // Проверяем, что запрашивающий — капитан, админ или участник команды.
  if (!isAdmin && team.captainId !== actorId) {
    const member = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: actorId } },
      select: { userId: true },
    });
    if (!member) {
      throw new AppError('Недостаточно прав: только участник команды может получить ссылку-приглашение', 'FORBIDDEN');
    }
  }

  let { inviteCode } = team;

  // Генерируем inviteCode если его ещё нет
  if (!inviteCode) {
    inviteCode = uuidv4();
    await prisma.team.update({
      where: { id: teamId },
      data: { inviteCode },
    });
  }

  const inviteUrl = `${process.env.FRONTEND_URL}/teams/join/${inviteCode}`;
  return { inviteUrl };
}

/**
 * Вступить в команду по коду приглашения.
 * @param {string} userId - ID пользователя
 * @param {string} inviteCode - Код приглашения
 * @returns {Promise<object>} Созданный TeamMember
 */
async function joinByInvite(userId, inviteCode) {
  // Ищем команду по inviteCode
  const team = await prisma.team.findUnique({ where: { inviteCode } });

  if (!team) {
    throw new AppError('Неверный код приглашения', 'NOT_FOUND');
  }

  if (team.isArchived) {
    throw new AppError('Команда архивирована', 'VALIDATION_ERROR');
  }

  // Проверяем, что пользователь ещё не в команде
  const existing = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId: team.id, userId } },
  });

  if (existing) {
    throw new AppError('Вы уже являетесь участником этой команды', 'VALIDATION_ERROR');
  }

  // Добавляем как PLAYER
  const member = await prisma.teamMember.create({
    data: {
      teamId: team.id,
      userId,
      role: 'PLAYER',
    },
    include: {
      user: {
        select: { id: true, nickname: true, avatarUrl: true },
      },
      team: true,
    },
  });

  return member;
}

/**
 * Удалить участника из команды.
 * Только капитан может удалять участников. Нельзя удалить самого капитана.
 * @param {string} teamId - ID команды
 * @param {string} userId - ID удаляемого участника
 * @param {string} captainId - ID капитана (инициатор операции)
 * @returns {Promise<void>}
 */
async function removeMember(teamId, userId, captainId) {
  const team = await prisma.team.findUnique({ where: { id: teamId } });

  if (!team) {
    throw new AppError('Команда не найдена', 'NOT_FOUND');
  }

  // Проверяем права капитана
  if (team.captainId !== captainId) {
    throw new AppError('Недостаточно прав: только капитан может удалять участников', 'FORBIDDEN');
  }

  // Нельзя удалить самого капитана
  if (userId === captainId) {
    throw new AppError('Нельзя удалить капитана из команды', 'VALIDATION_ERROR');
  }

  // Проверяем, что участник существует
  const member = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
  });

  if (!member) {
    throw new AppError('Участник не найден в команде', 'NOT_FOUND');
  }

  await prisma.teamMember.delete({
    where: { teamId_userId: { teamId, userId } },
  });
}

/**
 * Получить список команд с фильтрацией и курсорной пагинацией.
 * @param {object} filters - { cityId?, cursor?, limit? }
 * @returns {Promise<{teams: object[], nextCursor: string|null}>}
 */
async function getTeams(filters = {}) {
  const { cityId, cursor, limit = 20, includeArchived = false, search } = filters;

  const where = {};
  if (cityId) where.cityId = cityId;
  if (!includeArchived) where.isArchived = false;
  if (search) {
    where.name = {
      contains: search,
      mode: 'insensitive',
    };
  }

  const queryOptions = {
    where,
    take: limit + 1, // Берём на 1 больше для определения nextCursor
    orderBy: { name: 'asc' },
    include: {
      city: true,
      _count: { select: { members: true } },
    },
  };

  if (cursor) {
    queryOptions.cursor = { id: cursor };
    queryOptions.skip = 1; // Пропускаем сам курсор
  }

  const teams = await prisma.team.findMany(queryOptions);

  let nextCursor = null;
  if (teams.length > limit) {
    const lastTeam = teams.pop();
    nextCursor = lastTeam.id;
  }

  return { teams, nextCursor };
}

/**
 * Обновить команду (только капитан).
 */
async function updateTeam(teamId, captainId, data) {
  const { name, logoUrl, cityId } = data;
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!team) throw new AppError('Команда не найдена', 'NOT_FOUND');
  if (team.captainId !== captainId) {
    throw new AppError('Недостаточно прав: только капитан может редактировать команду', 'FORBIDDEN');
  }
  if (team.isArchived) {
    throw new AppError('Архивная команда недоступна для редактирования', 'VALIDATION_ERROR');
  }

  const updateData = {};
  if (name !== undefined) {
    if (typeof name !== 'string' || name.trim().length < 2) {
      throw new AppError('Название команды должно содержать минимум 2 символа', 'VALIDATION_ERROR');
    }
    updateData.name = name.trim();
  }
  if (logoUrl !== undefined) updateData.logoUrl = logoUrl || null;
  if (cityId !== undefined) {
    if (cityId) {
      const city = await prisma.city.findUnique({ where: { id: cityId } });
      if (!city) throw new AppError('Город не найден', 'NOT_FOUND');
    }
    updateData.cityId = cityId || null;
  }

  if (Object.keys(updateData).length === 0) {
    return getTeam(teamId);
  }

  await prisma.team.update({
    where: { id: teamId },
    data: updateData,
  });

  return getTeam(teamId);
}

/**
 * Архивировать команду (скрыть из списков). Только капитан.
 */
async function archiveTeam(teamId, captainId) {
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!team) throw new AppError('Команда не найдена', 'NOT_FOUND');
  if (team.captainId !== captainId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }
  await prisma.team.update({
    where: { id: teamId },
    data: { isArchived: true },
  });
}

/**
 * Получить команды текущего пользователя
 * @param {string} userId - ID пользователя
 * @returns {Promise<object[]>} Список команд пользователя
 */
async function getUserTeams(userId) {
  const teams = await prisma.team.findMany({
    where: {
      members: {
        some: {
          userId: userId,
        },
      },
      isArchived: false,
    },
    include: {
      city: true,
      _count: {
        select: { members: true },
      },
    },
    orderBy: {
      name: 'asc',
    },
  });
  
  return teams;
}

module.exports = {
  createTeam,
  getTeam,
  generateInviteLink,
  getUserTeams,
  joinByInvite,
  removeMember,
  getTeams,
  updateTeam,
  archiveTeam,
};
