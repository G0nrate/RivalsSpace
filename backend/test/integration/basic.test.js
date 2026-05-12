/**
 * Базовые интеграционные тесты для проверки работы системы
 */

describe('Basic Integration Tests', () => {
  test('1. Проверка работы функции генерации токенов', () => {
    // Простая проверка, что функция существует
    const authService = require('../../src/services/auth.service');
    expect(typeof authService.generateTokens).toBe('function');
  });

  test('2. Проверка работы функции генерации турнирной сетки', () => {
    const tournamentBracket = require('../../src/utils/tournamentBracket');
    expect(typeof tournamentBracket.generateTournamentBracket).toBe('function');
    expect(typeof tournamentBracket.fisherYatesShuffle).toBe('function');
    expect(typeof tournamentBracket.buildSingleEliminationStructure).toBe('function');
  });

  test('3. Проверка работы функции расчета раундов', () => {
    const tournamentBracket = require('../../src/utils/tournamentBracket');
    expect(tournamentBracket.calculateTotalRounds(2)).toBe(1);
    expect(tournamentBracket.calculateTotalRounds(4)).toBe(2);
    expect(tournamentBracket.calculateTotalRounds(8)).toBe(3);
    expect(tournamentBracket.calculateTotalRounds(16)).toBe(4);
  });

  test('4. Проверка допустимых количеств команд', () => {
    const tournamentBracket = require('../../src/utils/tournamentBracket');
    expect(tournamentBracket.isValidTeamCount(4)).toBe(true);
    expect(tournamentBracket.isValidTeamCount(8)).toBe(true);
    expect(tournamentBracket.isValidTeamCount(16)).toBe(true);
    expect(tournamentBracket.isValidTeamCount(32)).toBe(true);
    expect(tournamentBracket.isValidTeamCount(6)).toBe(false);
    expect(tournamentBracket.isValidTeamCount(10)).toBe(false);
  });

  test('5. Проверка названий раундов', () => {
    const tournamentBracket = require('../../src/utils/tournamentBracket');
    expect(tournamentBracket.getRoundName(1, 3)).toBe('Четвертьфинал');
    expect(tournamentBracket.getRoundName(2, 3)).toBe('Полуфинал');
    expect(tournamentBracket.getRoundName(3, 3)).toBe('Финал');
    expect(tournamentBracket.getRoundName(1, 4)).toBe('Раунд 1');
    expect(tournamentBracket.getRoundName(2, 4)).toBe('Четвертьфинал');
  });
});