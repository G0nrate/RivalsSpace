/**
 * Автоматизированные тесты для утилит генерации турнирной сетки
 */

const {
  fisherYatesShuffle,
  buildSingleEliminationStructure,
  buildRoundRobinSchedule,
  getRoundName,
  calculateTotalRounds,
  isValidTeamCount,
  generateTournamentBracket
} = require('../../src/utils/tournamentBracket');

describe('Tournament Bracket Utilities - Unit Tests', () => {
  const testTeams = [
    { id: 1, name: 'Team A' },
    { id: 2, name: 'Team B' },
    { id: 3, name: 'Team C' },
    { id: 4, name: 'Team D' },
    { id: 5, name: 'Team E' },
    { id: 6, name: 'Team F' },
    { id: 7, name: 'Team G' },
    { id: 8, name: 'Team H' }
  ];

  describe('1. fisherYatesShuffle', () => {
    test('Генерация корректного перемешивания', () => {
      const original = [1, 2, 3, 4, 5];
      const shuffled = fisherYatesShuffle([...original]);
      
      expect(shuffled).toHaveLength(original.length);
      original.forEach(item => {
        expect(shuffled).toContain(item);
      });
    });

    test('Перемешивание массива команд', () => {
      const shuffled = fisherYatesShuffle([...testTeams]);
      expect(shuffled).toHaveLength(testTeams.length);
      testTeams.forEach(team => {
        expect(shuffled).toContainEqual(team);
      });
    });
  });

  describe('2. buildSingleEliminationStructure', () => {
    test('Создание сетки для 4 команд', () => {
      const teams = testTeams.slice(0, 4);
      const rounds = buildSingleEliminationStructure(teams);
      
      expect(rounds).toHaveLength(2);
      expect(rounds[0]).toMatchObject({ roundNumber: 1 });
      expect(rounds[0].matches).toHaveLength(2);
      expect(rounds[1]).toMatchObject({ roundNumber: 2 });
      expect(rounds[1].matches).toHaveLength(1);
    });

    test('Создание сетки для 8 команд', () => {
      const teams = testTeams.slice(0, 8);
      const rounds = buildSingleEliminationStructure(teams);
      
      expect(rounds).toHaveLength(3);
      expect(rounds[0].matches).toHaveLength(4);
      expect(rounds[1].matches).toHaveLength(2);
      expect(rounds[2].matches).toHaveLength(1);
    });

    test('Обработка нечетного количества команд', () => {
      const teams = testTeams.slice(0, 5);
      const rounds = buildSingleEliminationStructure(teams);
      
      expect(rounds[0].matches).toHaveLength(3); // 5 команд -> 3 матча в первом раунде
    });
  });

  describe('3. buildRoundRobinSchedule', () => {
    test('Создание расписания для 4 команд', () => {
      const teams = testTeams.slice(0, 4);
      const rounds = buildRoundRobinSchedule(teams);
      
      expect(rounds).toHaveLength(3);
      rounds.forEach(round => {
        expect(round.matches).toHaveLength(2);
      });
    });

    test('Создание расписания для 5 команд (с фиктивной)', () => {
      const teams = testTeams.slice(0, 5);
      const rounds = buildRoundRobinSchedule(teams);
      
      expect(rounds).toHaveLength(5);
    });

    test('Каждая команда играет с каждой', () => {
      const teams = testTeams.slice(0, 4);
      const rounds = buildRoundRobinSchedule(teams);
      const allMatches = rounds.flatMap(r => r.matches);
      
      // Проверяем, что каждая команда встречается с каждой
      const teamIds = teams.map(t => t.id);
      for (let i = 0; i < teamIds.length; i++) {
        for (let j = i + 1; j < teamIds.length; j++) {
          const hasMatch = allMatches.some(m => 
            (m.homeTeam?.id === teamIds[i] && m.awayTeam?.id === teamIds[j]) ||
            (m.homeTeam?.id === teamIds[j] && m.awayTeam?.id === teamIds[i])
          );
          expect(hasMatch).toBe(true);
        }
      }
    });
  });

  describe('4. getRoundName', () => {
    test('Корректные названия раундов', () => {
      // Для 3 раундов: 1=Четвертьфинал, 2=Полуфинал, 3=Финал
      expect(getRoundName(1, 3)).toBe('Четвертьфинал');
      expect(getRoundName(2, 3)).toBe('Полуфинал');
      expect(getRoundName(3, 3)).toBe('Финал');
      // Для 4 раундов: 1=Раунд 1, 2=Четвертьфинал, 3=Полуфинал, 4=Финал
      expect(getRoundName(1, 4)).toBe('Раунд 1');
      expect(getRoundName(2, 4)).toBe('Четвертьфинал');
      expect(getRoundName(3, 4)).toBe('Полуфинал');
      expect(getRoundName(4, 4)).toBe('Финал');
      // Для 5 раундов: 1=Раунд 1, 2=Раунд 2, 3=Четвертьфинал, 4=Полуфинал, 5=Финал
      expect(getRoundName(1, 5)).toBe('Раунд 1');
      expect(getRoundName(2, 5)).toBe('Раунд 2');
      expect(getRoundName(3, 5)).toBe('Четвертьфинал');
      expect(getRoundName(4, 5)).toBe('Полуфинал');
      expect(getRoundName(5, 5)).toBe('Финал');
    });

    test('Некорректный номер раунда', () => {
      expect(getRoundName(0, 3)).toBe('Раунд 0');
      expect(getRoundName(5, 3)).toBe('Раунд 5');
    });
  });

  describe('5. calculateTotalRounds', () => {
    test('Расчет количества раундов', () => {
      expect(calculateTotalRounds(2)).toBe(1);
      expect(calculateTotalRounds(4)).toBe(2);
      expect(calculateTotalRounds(8)).toBe(3);
      expect(calculateTotalRounds(16)).toBe(4);
      expect(calculateTotalRounds(32)).toBe(5);
    });

    test('Некорректное количество команд', () => {
      expect(calculateTotalRounds(0)).toBe(-Infinity);
      expect(calculateTotalRounds(1)).toBe(0);
    });
  });

  describe('6. isValidTeamCount', () => {
    test('Проверка допустимых количеств команд', () => {
      expect(isValidTeamCount(4)).toBe(true);
      expect(isValidTeamCount(8)).toBe(true);
      expect(isValidTeamCount(16)).toBe(true);
      expect(isValidTeamCount(32)).toBe(true);
      
      expect(isValidTeamCount(2)).toBe(false);
      expect(isValidTeamCount(6)).toBe(false);
      expect(isValidTeamCount(10)).toBe(false);
      expect(isValidTeamCount(20)).toBe(false);
      expect(isValidTeamCount(64)).toBe(false);
    });
  });

  describe('7. generateTournamentBracket', () => {
    test('Генерация сетки SINGLE_ELIMINATION', () => {
      const bracket = generateTournamentBracket('SINGLE_ELIMINATION', testTeams.slice(0, 4));
      
      expect(bracket.format).toBe('SINGLE_ELIMINATION');
      expect(bracket.rounds).toHaveLength(2);
      expect(bracket.totalRounds).toBe(2);
    });

    test('Генерация сетки ROUND_ROBIN', () => {
      const bracket = generateTournamentBracket('ROUND_ROBIN', testTeams.slice(0, 4));
      
      expect(bracket.format).toBe('ROUND_ROBIN');
      expect(bracket.rounds).toHaveLength(3);
      expect(bracket.totalRounds).toBe(3);
    });

    test('Генерация сетки DOUBLE_ELIMINATION', () => {
      const bracket = generateTournamentBracket('DOUBLE_ELIMINATION', testTeams.slice(0, 4));
      
      expect(bracket.format).toBe('DOUBLE_ELIMINATION');
      expect(bracket.upperBracket).toBeDefined();
      expect(bracket.lowerBracket).toBeDefined();
      expect(bracket.grandFinal).toBeDefined();
      expect(bracket.totalRounds).toBe(2);
    });

    test('Ошибка для неизвестного формата', () => {
      expect(() => {
        generateTournamentBracket('UNKNOWN_FORMAT', testTeams.slice(0, 4));
      }).toThrow('Неизвестный формат турнира');
    });
  });
});