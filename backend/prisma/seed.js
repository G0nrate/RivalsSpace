/**
 * Seed: много демо-данных для презентации продукта.
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const CITIES = ['Минск', 'Брест', 'Витебск', 'Гомель', 'Гродно', 'Могилёв', 'Бобруйск', 'Пинск', 'Мозырь', 'Барановичи'];
const POSITIONS = ['GOALKEEPER', 'DEFENDER', 'MIDFIELDER', 'FORWARD'];
const MATCH_FORMATS = ['FIVE_A_SIDE', 'SIX_A_SIDE', 'SEVEN_A_SIDE', 'ELEVEN_A_SIDE'];
const MATCH_TYPES = ['FRIENDLY', 'COMPETITIVE', 'TOURNAMENT'];
const MATCH_STATUSES = ['OPEN', 'IN_PROGRESS', 'FINISHED', 'CANCELLED'];
const TOURNAMENT_FORMATS = ['SINGLE_ELIMINATION', 'ROUND_ROBIN'];

const FIRST_NAMES = ['Иван', 'Павел', 'Сергей', 'Никита', 'Денис', 'Артём', 'Алексей', 'Виктор', 'Роман', 'Максим', 'Егор', 'Кирилл', 'Дмитрий', 'Михаил', 'Глеб'];
const LAST_NAMES = ['Иванов', 'Петров', 'Сидоров', 'Козлов', 'Савин', 'Лукин', 'Воронов', 'Громов', 'Калинин', 'Федоров', 'Соколов', 'Лебедев', 'Поляков', 'Голубев', 'Климов'];
const CLUB_WORDS_1 = ['Динамо', 'Локомотив', 'Юнайтед', 'Атлетик', 'Спартак', 'Феникс', 'Торпедо', 'Виктория', 'Легион', 'Олимп'];
const CLUB_WORDS_2 = ['Минск', 'Брест', 'Север', 'Юг', 'Центр', 'Прайм', 'Арена', 'Ривалс', 'Град', 'Академия'];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFrom(list) {
  return list[randomInt(0, list.length - 1)];
}

function randomDateFromNow(daysMin, daysMax) {
  const now = Date.now();
  const days = randomInt(daysMin, daysMax);
  const hours = randomInt(0, 23);
  return new Date(now + (days * 24 + hours) * 3600000);
}

async function main() {
  console.log('🧹 Очистка БД...');
  await prisma.matchReminderSent.deleteMany();
  await prisma.matchReminderSubscription.deleteMany();
  await prisma.activityReaction.deleteMany();
  await prisma.activityComment.deleteMany();
  await prisma.userFollow.deleteMany();
  await prisma.userAchievement.deleteMany();
  await prisma.achievement.deleteMany();
  await prisma.userReputation.deleteMany();
  await prisma.matchEvent.deleteMany();
  await prisma.matchResult.deleteMany();
  await prisma.matchParticipant.deleteMany();
  await prisma.tournamentMatch.deleteMany();
  await prisma.tournamentParticipant.deleteMany();
  await prisma.tournament.deleteMany();
  await prisma.match.deleteMany();
  await prisma.teamMember.deleteMany();
  await prisma.team.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.organizerRequest.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.playerStats.deleteMany();
  await prisma.user.deleteMany({ where: { nickname: { not: 'Gonrate' } } });
  await prisma.venue.deleteMany();
  await prisma.city.deleteMany();
  console.log('✅ Очищено');

  const cityMap = {};
  for (const name of CITIES) {
    cityMap[name] = await prisma.city.create({ data: { name } });
  }
  const cityList = Object.values(cityMap);
  console.log(`✅ Города: ${cityList.length}`);

  const { randomUUID } = require('crypto');
  const achievementDefs = [
    { code: 'FIRST_MATCH', title: 'Дебют', description: 'Сыграйте первый матч на платформе', xpReward: 40 },
    { code: 'FIRST_WIN', title: 'Первая победа', description: 'Выиграйте первый матч', xpReward: 60 },
    { code: 'MATCHES_10', title: 'Регуляр', description: '10 завершённых матчей', xpReward: 120 },
    { code: 'GOALS_5', title: 'Бомбардир', description: '5 голов в статистике', xpReward: 80 },
  ];
  for (const a of achievementDefs) {
    await prisma.achievement.create({
      data: { id: randomUUID(), ...a },
    });
  }
  console.log(`✅ Достижения: ${achievementDefs.length}`);

  const venueTypes = ['GRASS', 'ARTIFICIAL', 'INDOOR'];
  const venues = [];
  for (const city of cityList) {
    for (let i = 1; i <= 3; i += 1) {
      const venue = await prisma.venue.create({
        data: {
          name: `${city.name} Арена ${i}`,
          address: `${city.name}, ул. Спортивная, ${i * 7}`,
          cityId: city.id,
          type: randomFrom(venueTypes),
          capacity: randomFrom([10, 12, 14, 18, 22]),
          rating: randomInt(35, 50) / 10,
        },
      });
      venues.push(venue);
    }
  }
  console.log(`✅ Площадки: ${venues.length}`);

  let admin = await prisma.user.findUnique({ where: { nickname: 'Gonrate' } });
  const adminHash = await bcrypt.hash('Zaimer145', 10);
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        email: 'admin@football.local',
        passwordHash: adminHash,
        nickname: 'Gonrate',
        fullName: 'Admin Gonrate',
        isAdmin: true,
        isOrganizer: true,
        cityId: cityList[0].id,
        rating: 1600,
        balance: 2500,
      },
    });
  } else {
    admin = await prisma.user.update({
      where: { id: admin.id },
      data: {
        email: 'admin@football.local',
        passwordHash: adminHash,
        isAdmin: true,
        isOrganizer: true,
        cityId: cityList[0].id,
        balance: 2500,
      },
    });
  }
  await prisma.playerStats.upsert({
    where: { userId: admin.id },
    update: { matchesPlayed: 120, wins: 78, losses: 25, draws: 17, goals: 38, assists: 44, saves: 12 },
    create: { userId: admin.id, matchesPlayed: 120, wins: 78, losses: 25, draws: 17, goals: 38, assists: 44, saves: 12 },
  });

  const userPasswordHash = await bcrypt.hash('Test1234', 10);
  const users = [admin];

  for (let i = 1; i <= 140; i += 1) {
    const first = randomFrom(FIRST_NAMES);
    const last = randomFrom(LAST_NAMES);
    const nickname = `Player${String(i).padStart(3, '0')}`;
    const position = randomFrom(POSITIONS);
    const user = await prisma.user.create({
      data: {
        email: `demo.player${i}@example.com`,
        passwordHash: userPasswordHash,
        nickname,
        fullName: `${first} ${last}`,
        cityId: randomFrom(cityList).id,
        position,
        rating: randomInt(900, 1700),
        age: randomInt(16, 40),
        height: randomInt(165, 198),
        weight: randomInt(58, 100),
        isOrganizer: i % 8 === 0,
        balance: randomInt(50, 900),
        frozenBalance: randomInt(0, 140),
      },
    });
    await prisma.playerStats.create({
      data: {
        userId: user.id,
        matchesPlayed: randomInt(4, 80),
        wins: randomInt(1, 40),
        losses: randomInt(1, 28),
        draws: randomInt(0, 14),
        goals: position === 'FORWARD' ? randomInt(6, 60) : randomInt(0, 20),
        assists: randomInt(0, 35),
        saves: position === 'GOALKEEPER' ? randomInt(8, 90) : randomInt(0, 4),
        yellowCards: randomInt(0, 8),
        redCards: randomInt(0, 2),
      },
    });
    users.push(user);
  }
  console.log(`✅ Пользователи: ${users.length}`);

  const teams = [];
  const teamCaptains = users.filter((u, idx) => idx > 0 && idx % 4 === 0).slice(0, 32);
  for (let i = 0; i < teamCaptains.length; i += 1) {
    const captain = teamCaptains[i];
    const city = randomFrom(cityList);
    const team = await prisma.team.create({
      data: {
        name: `${randomFrom(CLUB_WORDS_1)} ${randomFrom(CLUB_WORDS_2)} ${i + 1}`,
        captainId: captain.id,
        cityId: city.id,
        rating: randomInt(950, 1800),
      },
    });
    await prisma.teamMember.create({ data: { teamId: team.id, userId: captain.id, role: 'CAPTAIN' } });

    const membersPool = users.filter((u) => u.id !== captain.id);
    const memberCount = randomInt(4, 8);
    const used = new Set([captain.id]);
    for (let k = 0; k < memberCount; k += 1) {
      let candidate = randomFrom(membersPool);
      while (used.has(candidate.id)) candidate = randomFrom(membersPool);
      used.add(candidate.id);
      await prisma.teamMember.create({ data: { teamId: team.id, userId: candidate.id, role: 'PLAYER' } });
    }
    teams.push(team);
  }
  console.log(`✅ Команды: ${teams.length}`);

  const organizers = users.filter((u) => u.isOrganizer || u.isAdmin);
  const positionsOnField = ['GK', 'DEF', 'MID', 'FWD'];
  const matches = [];

  for (let i = 1; i <= 130; i += 1) {
    const organizer = randomFrom(organizers);
    const city = randomFrom(cityList);
    const cityVenues = venues.filter((v) => v.cityId === city.id);
    const venue = cityVenues.length ? randomFrom(cityVenues) : null;
    const format = randomFrom(MATCH_FORMATS);
    const type = randomFrom(MATCH_TYPES);
    const status = randomFrom(MATCH_STATUSES);
    const dateTime = status === 'FINISHED' || status === 'CANCELLED'
      ? randomDateFromNow(-90, -1)
      : randomDateFromNow(-1, 90);

    const match = await prisma.match.create({
      data: {
        title: `${city.name}: ${type === 'FRIENDLY' ? 'Товарищеский' : type === 'COMPETITIVE' ? 'Рейтинговый' : 'Турнирный'} матч #${i}`,
        cityId: city.id,
        venueId: venue?.id ?? null,
        organizerId: organizer.id,
        format,
        type,
        status,
        dateTime,
        entryFee: randomFrom([0, 0, 0, 5, 10, 15, 20, 30]),
        prizePool: randomFrom([0, 0, 0, 50, 100, 200, 300]),
        isPrivate: false,
        participationType: type === 'TOURNAMENT' ? 'TEAM' : 'INDIVIDUAL',
      },
    });

    const participantCount = randomInt(2, format === 'ELEVEN_A_SIDE' ? 20 : format === 'SEVEN_A_SIDE' ? 12 : 10);
    const usedUsers = new Set();
    for (let j = 0; j < participantCount; j += 1) {
      let user = randomFrom(users);
      while (usedUsers.has(user.id)) user = randomFrom(users);
      usedUsers.add(user.id);

      const isComp = type === 'COMPETITIVE' || type === 'TOURNAMENT';
      await prisma.matchParticipant.create({
        data: {
          matchId: match.id,
          userId: user.id,
          teamId: type === 'TOURNAMENT' ? randomFrom(teams).id : null,
          side: isComp ? randomFrom(['1', '2']) : null,
          position: isComp ? randomFrom(positionsOnField) : null,
        },
      });
    }

    if (status === 'IN_PROGRESS' || status === 'FINISHED') {
      const participants = await prisma.matchParticipant.findMany({ where: { matchId: match.id } });
      const eventCount = randomInt(2, 8);
      for (let e = 0; e < eventCount; e += 1) {
        const player = randomFrom(participants);
        await prisma.matchEvent.create({
          data: {
            matchId: match.id,
            type: randomFrom(['GOAL', 'ASSIST', 'YELLOW_CARD', 'RED_CARD']),
            playerId: player.userId,
            minute: randomInt(1, 90),
          },
        });
      }
    }

    if (status === 'FINISHED') {
      await prisma.matchResult.create({
        data: {
          matchId: match.id,
          team1Score: randomInt(0, 7),
          team2Score: randomInt(0, 7),
          resultType: randomFrom(['TEAM_1', 'TEAM_2', 'DRAW']),
        },
      });
    }

    matches.push(match);
  }
  console.log(`✅ Матчи: ${matches.length}`);

  const tournaments = [];
  for (let i = 1; i <= 22; i += 1) {
    const organizer = randomFrom(organizers);
    const city = randomFrom(cityList);
    const teamCount = randomFrom([4, 8, 16]);
    const status = randomFrom(['REGISTRATION', 'IN_PROGRESS', 'FINISHED']);
    const startDate = randomDateFromNow(-25, 60);
    const endDate = new Date(startDate.getTime() + randomInt(4, 20) * 24 * 3600000);

    const tournament = await prisma.tournament.create({
      data: {
        name: `${city.name} Cup ${2026 + (i % 2)} #${i}`,
        cityId: city.id,
        organizerId: organizer.id,
        matchFormat: randomFrom(MATCH_FORMATS),
        tournamentFormat: randomFrom(TOURNAMENT_FORMATS),
        teamCount,
        startDate,
        endDate,
        entryFee: randomFrom([0, 20, 30, 40, 50]),
        // Без реальных финансовых транзакций призовой фонд в сиде не резервируется — только 0, иначе при
        // завершении турнира выплаты шли бы «из воздуха». Реальные призы — через API createTournament.
        prizePool: 0,
        status,
      },
    });

    const selectedTeams = [...teams].sort(() => Math.random() - 0.5).slice(0, teamCount);
    for (const team of selectedTeams) {
      await prisma.tournamentParticipant.create({
        data: { tournamentId: tournament.id, teamId: team.id },
      });
    }

    const tMatchesCount = randomInt(2, Math.max(3, Math.floor(teamCount / 2)));
    for (let r = 1; r <= tMatchesCount; r += 1) {
      const m = await prisma.match.create({
        data: {
          title: `${tournament.name} — Раунд ${r}`,
          cityId: city.id,
          organizerId: organizer.id,
          format: tournament.matchFormat,
          type: 'TOURNAMENT',
          status: status === 'REGISTRATION' ? 'OPEN' : randomFrom(['OPEN', 'IN_PROGRESS', 'FINISHED']),
          dateTime: randomDateFromNow(-10, 30),
          entryFee: 0,
          prizePool: 0,
          participationType: 'TEAM',
        },
      });
      await prisma.tournamentMatch.create({
        data: { matchId: m.id, tournamentId: tournament.id, round: r },
      });
    }

    tournaments.push(tournament);
  }
  console.log(`✅ Турниры: ${tournaments.length}`);

  for (const user of users.slice(0, 110)) {
    const txCount = randomInt(2, 8);
    let balanceCursor = randomInt(30, 900);
    for (let i = 0; i < txCount; i += 1) {
      const type = randomFrom(['DEPOSIT', 'WITHDRAWAL', 'ENTRY_FEE', 'PRIZE', 'REFUND', 'PROMO']);
      const amount = randomInt(5, 120);
      const delta = ['DEPOSIT', 'PRIZE', 'REFUND', 'PROMO'].includes(type) ? amount : -amount;
      const before = balanceCursor;
      balanceCursor = Math.max(0, before + delta);
      await prisma.transaction.create({
        data: {
          userId: user.id,
          type,
          amount,
          balanceBefore: before,
          balanceAfter: balanceCursor,
          status: randomFrom(['COMPLETED', 'COMPLETED', 'COMPLETED', 'PENDING']),
          description: `Демо транзакция ${type}`,
          relatedMatchId: Math.random() > 0.7 ? randomFrom(matches).id : null,
          relatedTournamentId: Math.random() > 0.8 ? randomFrom(tournaments).id : null,
          createdAt: randomDateFromNow(-120, -1),
        },
      });
    }
  }
  console.log('✅ Транзакции');

  for (const user of users.slice(0, 120)) {
    const nCount = randomInt(1, 5);
    for (let i = 0; i < nCount; i += 1) {
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: randomFrom(['MATCH_INVITE', 'TEAM_INVITE', 'MATCH_UPDATE', 'SYSTEM']),
          message: randomFrom([
            'Вас пригласили в матч',
            'Обновился статус матча',
            'Команда отправила приглашение',
            'Начислен бонус за активность',
            'Турнирная сетка обновлена',
          ]),
          isRead: Math.random() > 0.45,
          createdAt: randomDateFromNow(-40, 0),
        },
      });
    }
  }
  console.log('✅ Уведомления');

  for (const user of users.filter((u, idx) => idx % 13 === 0 && !u.isOrganizer && !u.isAdmin).slice(0, 12)) {
    await prisma.organizerRequest.create({
      data: {
        userId: user.id,
        status: randomFrom(['PENDING', 'APPROVED', 'REJECTED']),
        createdAt: randomDateFromNow(-90, -3),
      },
    });
  }
  console.log('✅ Заявки на организатора');

  console.log('\n🎉 Демо БД готова!');
  console.log(`Города: ${cityList.length}`);
  console.log(`Площадки: ${venues.length}`);
  console.log(`Пользователи: ${users.length}`);
  console.log(`Команды: ${teams.length}`);
  console.log(`Матчи: ${matches.length}`);
  console.log(`Турниры: ${tournaments.length}`);
  console.log('\nДемо-аккаунты:');
  console.log('  admin: Gonrate / Zaimer145');
  console.log('  игроки: Player001..Player140 / Test1234');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
