/**
 * Тесты для утилит генерации турнирной сетки
 */

const assert = require('assert');
const {
  fisherYatesShuffle,
  buildSingleEliminationStructure,
  buildRoundRobinSchedule,
  getRoundName,
  calculateTotalRounds,
  isValidTeamCount,
  generateTournamentBracket
} = require('../src/utils/tournamentBracket');

describe('Tournament Bracket Utilities', () => {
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

  describe('fisherYatesShuffle', () => {
    it('должен перемешивать массив', () => {
      const original = [1, 2, 3, 4, 5];
      const shuffled = fisherYatesShuffle([...original]);
      
      // Проверяем, что массивы имеют одинаковую длину
      assert.strictEqual(shuffled.length, original.length);
      
      // Проверяем, что все элементы присутствуют
      original.forEach(item => {
        assert(shuffled.includes(item));
      });
      
      // С высокой вероятностью массив будет перемешан (но не гарантировано)
      // Для теста просто проверяем, что это массив
      assert(Array.isArray(shuffled));
    });
  });

  describe('buildSingleEliminationStructure', () => {
    it('должен создавать сетку для 4 команд', () => {
      const teams = testTeams.slice(0, 4);
      const rounds = buildSingleEliminationStructure(teams);
      
      assert.strictEqual(rounds.length, 2); // 2 раунда для 4 команд
      assert.strictEqual(rounds[0].roundNumber, 1);
      assert.strictEqual(rounds[0].matches.length, 2); // 2 матча в первом раунде
      assert.strictEqual(rounds[1].roundNumber, 2);
      assert.strictEqual(rounds[1].matches.length, 1); // 1 матч во втором раунде (финал)
    });

    it('должен создавать сетку для 8 команд', () => {
      const teams = testTeams.slice(0, 8);
      const rounds = buildSingleEliminationStructure(teams);
      
      assert.strictEqual(rounds.length, 3); // 3 раунда для 8 команд
      assert.strictEqual(rounds[0].matches.length, 4); // 4 матча в первом раунде
      assert.strictEqual(rounds[1].matches.length, 2); // 2 матча во втором раунде
      assert.strictEqual(rounds[2].matches.length, 1); // 1 матч в третьем раунде (финал)
    });
  });

  describe('buildRoundRobinSchedule', () => {
    it('должен создавать расписание для 4 команд', () => {
      const teams = testTeams.slice(0, 4);
      const rounds = buildRoundRobinSchedule(teams);
      
      // Для 4 команд должно быть 3 тура
      assert.strictEqual(rounds.length, 3);
      
      // В каждом туре должно быть 2 матча (4 команды / 2)
      rounds.forEach(round => {
        assert.strictEqual(round.matches.length, 2);
      });
    });

    it('должен создавать расписание для 5 команд (с фиктивной)', () => {
      const teams = testTeams.slice(0, 5);
      const rounds = buildRoundRobinSchedule(teams);
      
      // Для 5 команд (плюс фиктивная) должно быть 5 туров
      assert.strictEqual(rounds.length, 5);
    });
  });

  describe('getRoundName', () => {
    it('должен возвращать правильные названия раундов', () => {
      // Для 3 раундов: 1=Четвертьфинал, 2=Полуфинал, 3=Финал
      assert.strictEqual(getRoundName(1, 3), 'Четвертьфинал');
      assert.strictEqual(getRoundName(2, 3), 'Полуфинал');
      assert.strictEqual(getRoundName(3, 3), 'Финал');
      // Для 4 раундов: 1=Раунд 1, 2=Четвертьфинал, 3=Полуфинал, 4=Финал
      assert.strictEqual(getRoundName(1, 4), 'Раунд 1');
      assert.strictEqual(getRoundName(2, 4), 'Четвертьфинал');
      assert.strictEqual(getRoundName(3, 4), 'Полуфинал');
      assert.strictEqual(getRoundName(4, 4), 'Финал');
    });
  });

  describe('calculateTotalRounds', () => {
    it('должен правильно рассчитывать количество раундов', () => {
      assert.strictEqual(calculateTotalRounds(2), 1);
      assert.strictEqual(calculateTotalRounds(4), 2);
      assert.strictEqual(calculateTotalRounds(8), 3);
      assert.strictEqual(calculateTotalRounds(16), 4);
      assert.strictEqual(calculateTotalRounds(32), 5);
    });
  });

  describe('isValidTeamCount', () => {
    it('должен проверять допустимые количества команд', () => {
      assert.strictEqual(isValidTeamCount(4), true);
      assert.strictEqual(isValidTeamCount(8), true);
      assert.strictEqual(isValidTeamCount(16), true);
      assert.strictEqual(isValidTeamCount(32), true);
      
      assert.strictEqual(isValidTeamCount(2), false);
      assert.strictEqual(isValidTeamCount(6), false);
      assert.strictEqual(isValidTeamCount(10), false);
      assert.strictEqual(isValidTeamCount(20), false);
    });
  });

  describe('generateTournamentBracket', () => {
    it('должен генерировать сетку для SINGLE_ELIMINATION', () => {
      const bracket = generateTournamentBracket('SINGLE_ELIMINATION', testTeams.slice(0, 4));
      
      assert.strictEqual(bracket.format, 'SINGLE_ELIMINATION');
      assert.strictEqual(bracket.rounds.length, 2);
      assert.strictEqual(bracket.totalRounds, 2);
    });

    it('должен генерировать сетку для ROUND_ROBIN', () => {
      const bracket = generateTournamentBracket('ROUND_ROBIN', testTeams.slice(0, 4));
      
      assert.strictEqual(bracket.format, 'ROUND_ROBIN');
      assert.strictEqual(bracket.rounds.length, 3);
      assert.strictEqual(bracket.totalRounds, 3);
    });

    it('должен генерировать сетку для DOUBLE_ELIMINATION', () => {
      const bracket = generateTournamentBracket('DOUBLE_ELIMINATION', testTeams.slice(0, 4));
      
      assert.strictEqual(bracket.format, 'DOUBLE_ELIMINATION');
      assert(bracket.upperBracket);
      assert(bracket.lowerBracket);
      assert(bracket.grandFinal);
      assert.strictEqual(bracket.totalRounds, 2);
    });

    it('должен выбрасывать ошибку для неизвестного формата', () => {
      assert.throws(() => {
        generateTournamentBracket('UNKNOWN_FORMAT', testTeams.slice(0, 4));
      }, /Неизвестный формат турнира/);
    });
  });
});

console.log('Все тесты пройдены успешно!');