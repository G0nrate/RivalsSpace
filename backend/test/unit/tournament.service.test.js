/**
 * Автоматизированные тесты для сервиса турниров
 */

// Мокаем зависимости
const mockTournamentCreate = jest.fn();

jest.mock('../../src/utils/prisma', () => {
  const tournamentParticipant = {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
  };
  return {
    tournament: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    tournamentParticipant,
    team: {
      findUnique: jest.fn(),
    },
    city: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((callback) =>
      Promise.resolve(
        callback({
          tournament: {
            findUnique: jest.fn(),
            update: jest.fn(),
            create: (...args) => mockTournamentCreate(...args),
          },
          tournamentParticipant,
          team: {
            findUnique: jest.fn(),
          },
        })
      )
    ),
  };
});

jest.mock('../../src/services/transaction.service', () => ({
  freezeBalance: jest.fn(),
  processTransaction: jest.fn(),
}));

const prisma = require('../../src/utils/prisma');
const transactionService = require('../../src/services/transaction.service');
const { createTournament, registerTeam } = require('../../src/services/tournament.service');
const { AppError } = require('../../src/middleware/error.middleware');

describe('Tournament Service - Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTournamentCreate.mockReset();
  });

  describe('1. createTournament', () => {
    test('Успешное создание турнира', async () => {
      const tournamentData = {
        name: 'Кубок Минска 2026',
        cityId: 'city-123',
        matchFormat: 'FIVE_A_SIDE',
        tournamentFormat: 'SINGLE_ELIMINATION',
        teamCount: 8,
        startDate: '2026-06-01T10:00:00Z',
        endDate: '2026-06-02T18:00:00Z',
        entryFee: 50,
        prizePool: 1000,
      };

      const mockCity = { id: 'city-123', name: 'Минск' };
      const mockOrganizer = {
        id: 'organizer-123',
        nickname: 'organizer',
        fullName: 'Organizer Name',
        avatarUrl: null,
        isOrganizer: true,
      };
      const mockTournament = {
        id: 'tournament-123',
        ...tournamentData,
        city: mockCity,
        organizer: mockOrganizer,
        status: 'REGISTRATION',
      };

      prisma.city.findUnique = jest.fn().mockResolvedValue(mockCity);
      mockTournamentCreate.mockResolvedValue(mockTournament);
      transactionService.processTransaction.mockResolvedValue({});

      const result = await createTournament('organizer-123', tournamentData);

      expect(mockTournamentCreate).toHaveBeenCalledWith({
        data: {
          name: tournamentData.name,
          cityId: tournamentData.cityId,
          organizerId: 'organizer-123',
          matchFormat: tournamentData.matchFormat,
          tournamentFormat: tournamentData.tournamentFormat,
          teamCount: tournamentData.teamCount,
          startDate: new Date(tournamentData.startDate),
          endDate: new Date(tournamentData.endDate),
          entryFee: tournamentData.entryFee,
          prizePool: tournamentData.prizePool,
          status: 'REGISTRATION',
        },
        include: {
          city: true,
          organizer: {
            select: {
              id: true,
              nickname: true,
              fullName: true,
              avatarUrl: true,
              isOrganizer: true,
            },
          },
        },
      });
      expect(transactionService.processTransaction).toHaveBeenCalledWith(
        'organizer-123',
        'TOURNAMENT_RESERVE',
        tournamentData.prizePool,
        expect.anything(),
        expect.objectContaining({ relatedTournamentId: mockTournament.id })
      );
      expect(result).toEqual(mockTournament);
    });

    test('При нулевом призовом фонде не списываем организатора', async () => {
      const tournamentData = {
        name: 'Кубок Минска 2026',
        cityId: 'city-123',
        matchFormat: 'FIVE_A_SIDE',
        tournamentFormat: 'SINGLE_ELIMINATION',
        teamCount: 8,
        startDate: '2026-06-01T10:00:00Z',
        endDate: '2026-06-02T18:00:00Z',
        entryFee: 50,
        prizePool: 0,
      };
      const mockTournament = {
        id: 'tournament-789',
        ...tournamentData,
        city: { id: 'city-123', name: 'Минск' },
        organizer: { id: 'organizer-123', nickname: 'o' },
        status: 'REGISTRATION',
      };
      mockTournamentCreate.mockResolvedValue(mockTournament);

      await createTournament('organizer-123', tournamentData);

      expect(transactionService.processTransaction).not.toHaveBeenCalled();
    });

    test('Ошибка при невалидных данных', async () => {
      const invalidData = {
        name: 'AB', // слишком короткое имя
        cityId: 'city-123',
        matchFormat: 'INVALID_FORMAT',
        tournamentFormat: 'SINGLE_ELIMINATION',
        teamCount: 3, // недопустимое количество команд
        startDate: '2026-06-01T10:00:00Z',
        endDate: '2026-06-02T18:00:00Z',
        entryFee: -10, // отрицательный взнос
        prizePool: -100, // отрицательный призовой фонд
      };

      await expect(createTournament('organizer-123', invalidData))
        .rejects.toThrow(AppError);
    });

    test('Ошибка при недопустимом количестве команд', async () => {
      const invalidData = {
        name: 'Кубок Минска',
        cityId: 'city-123',
        matchFormat: 'FIVE_A_SIDE',
        tournamentFormat: 'SINGLE_ELIMINATION',
        teamCount: 6, // не 4, 8, 16 или 32
        startDate: '2026-06-01T10:00:00Z',
        endDate: '2026-06-02T18:00:00Z',
        entryFee: 0,
        prizePool: 0,
      };

      await expect(createTournament('organizer-123', invalidData))
        .rejects.toThrow(AppError);
      await expect(createTournament('organizer-123', invalidData))
        .rejects.toThrow('Количество команд должно быть 4, 8, 16 или 32');
    });
  });

  describe('2. registerTeam', () => {
    test('Успешная регистрация команды', async () => {
      const mockTournament = {
        id: 'tournament-123',
        name: 'Кубок Минска',
        status: 'REGISTRATION',
        teamCount: 8,
        entryFee: 50,
        organizerId: 'organizer-123',
        _count: { participants: 4 },
      };

      const mockTeam = {
        id: 'team-123',
        name: 'Команда А',
        captainId: 'captain-123',
        isArchived: false,
      };

      const mockParticipant = {
        id: 'participant-123',
        tournamentId: 'tournament-123',
        teamId: 'team-123',
        team: mockTeam,
      };

      prisma.tournament.findUnique.mockResolvedValue(mockTournament);
      prisma.team.findUnique.mockResolvedValue(mockTeam);
      prisma.tournamentParticipant.findUnique.mockResolvedValue(null);
      prisma.tournamentParticipant.findFirst.mockResolvedValue(null);
      prisma.tournamentParticipant.create.mockResolvedValue(mockParticipant);
      transactionService.freezeBalance.mockResolvedValue({});

      const result = await registerTeam('tournament-123', 'team-123', 'captain-123');

      expect(prisma.tournament.findUnique).toHaveBeenCalledWith({
        where: { id: 'tournament-123' },
        include: { _count: { select: { participants: true } } },
      });
      expect(prisma.team.findUnique).toHaveBeenCalledWith({ where: { id: 'team-123' } });
      expect(prisma.tournamentParticipant.findUnique).toHaveBeenCalledWith({
        where: { tournamentId_teamId: { tournamentId: 'tournament-123', teamId: 'team-123' } },
      });
      expect(transactionService.freezeBalance).toHaveBeenCalledWith(
        'captain-123',
        50,
        expect.anything(),
        {
          relatedTournamentId: 'tournament-123',
          description: 'Взнос за турнир «Кубок Минска»',
        }
      );
      expect(result).toEqual(mockParticipant);
    });

    test('Ошибка при регистрации на закрытый турнир', async () => {
      const mockTournament = {
        id: 'tournament-123',
        status: 'IN_PROGRESS', // турнир уже начался
        teamCount: 8,
        _count: { participants: 4 },
      };

      prisma.tournament.findUnique.mockResolvedValue(mockTournament);

      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow(AppError);
      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow('Регистрация на турнир закрыта');
    });

    test('Ошибка при регистрации архивной команды', async () => {
      const mockTournament = {
        id: 'tournament-123',
        status: 'REGISTRATION',
        teamCount: 8,
        _count: { participants: 4 },
      };

      const mockTeam = {
        id: 'team-123',
        captainId: 'captain-123',
        isArchived: true, // архивная команда
      };

      prisma.tournament.findUnique.mockResolvedValue(mockTournament);
      prisma.team.findUnique.mockResolvedValue(mockTeam);

      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow(AppError);
      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow('Нельзя зарегистрировать архивную команду');
    });

    test('Ошибка при регистрации не капитаном', async () => {
      const mockTournament = {
        id: 'tournament-123',
        status: 'REGISTRATION',
        teamCount: 8,
        _count: { participants: 4 },
      };

      const mockTeam = {
        id: 'team-123',
        captainId: 'real-captain-123', // другой капитан
        isArchived: false,
      };

      prisma.tournament.findUnique.mockResolvedValue(mockTournament);
      prisma.team.findUnique.mockResolvedValue(mockTeam);

      await expect(registerTeam('tournament-123', 'team-123', 'wrong-captain-123'))
        .rejects.toThrow(AppError);
      await expect(registerTeam('tournament-123', 'team-123', 'wrong-captain-123'))
        .rejects.toThrow('Только капитан команды может зарегистрировать её на турнир');
    });

    test('Ошибка при дублировании регистрации', async () => {
      const mockTournament = {
        id: 'tournament-123',
        status: 'REGISTRATION',
        teamCount: 8,
        _count: { participants: 4 },
      };

      const mockTeam = {
        id: 'team-123',
        captainId: 'captain-123',
        isArchived: false,
      };

      const mockExistingParticipant = {
        id: 'existing-participant',
        tournamentId: 'tournament-123',
        teamId: 'team-123',
      };

      prisma.tournament.findUnique.mockResolvedValue(mockTournament);
      prisma.team.findUnique.mockResolvedValue(mockTeam);
      prisma.tournamentParticipant.findUnique.mockResolvedValue(mockExistingParticipant);

      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow(AppError);
      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow('Команда уже зарегистрирована в этом турнире');
    });

    test('Ошибка при заполненном турнире', async () => {
      const mockTournament = {
        id: 'tournament-123',
        status: 'REGISTRATION',
        teamCount: 8,
        _count: { participants: 8 }, // турнир заполнен
      };

      const mockTeam = {
        id: 'team-123',
        captainId: 'captain-123',
        isArchived: false,
      };

      prisma.tournament.findUnique.mockResolvedValue(mockTournament);
      prisma.team.findUnique.mockResolvedValue(mockTeam);
      prisma.tournamentParticipant.findUnique.mockResolvedValue(null);

      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow(AppError);
      await expect(registerTeam('tournament-123', 'team-123', 'captain-123'))
        .rejects.toThrow('Все места в турнире заняты');
    });
  });
});