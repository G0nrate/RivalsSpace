/**
 * Утилиты для генерации турнирных сеток
 */

/**
 * Алгоритм перемешивания Фишера-Йейтса.
 * @param {Array} array - Массив для перемешивания
 * @returns {Array} Перемешанный массив (мутирует оригинал)
 */
function fisherYatesShuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * Генерация сетки для олимпийской системы (single elimination)
 * @param {Array} teams - Массив команд
 * @returns {Array} Массив раундов с матчами
 */
function buildSingleEliminationStructure(teams) {
  const rounds = [];
  let current = teams.map((team, index) => ({
    homeTeam: index % 2 === 0 ? team : null,
    awayTeam: index % 2 === 1 ? team : null,
  }));
  let roundNumber = 1;
  
  while (current.length > 0) {
    const matches = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = current[i + 1];
      if (!right) {
        // Если нечетное количество команд в раунде
        matches.push({
          homeTeam: left?.homeTeam || left?.awayTeam || null,
          awayTeam: null,
        });
      } else {
        matches.push({
          homeTeam: left?.homeTeam || left?.awayTeam || null,
          awayTeam: right?.homeTeam || right?.awayTeam || null,
        });
      }
    }
    rounds.push({ roundNumber, matches });
    if (matches.length === 1) break;
    current = new Array(matches.length).fill(null).map(() => ({ homeTeam: null, awayTeam: null }));
    roundNumber += 1;
  }
  
  return rounds;
}

/**
 * Генерация расписания для круговой системы (round robin)
 * @param {Array} teams - Массив команд
 * @returns {Array} Массив раундов с матчами
 */
function buildRoundRobinSchedule(teams) {
  const pool = [...teams];
  if (pool.length % 2 === 1) pool.push(null); // Добавляем фиктивную команду для четного количества
  
  const rounds = [];
  const totalRounds = pool.length - 1;
  const half = pool.length / 2;
  let arr = [...pool];
  
  for (let round = 1; round <= totalRounds; round += 1) {
    const matches = [];
    for (let i = 0; i < half; i += 1) {
      const a = arr[i];
      const b = arr[arr.length - 1 - i];
      if (a && b) {
        matches.push({ homeTeam: a, awayTeam: b });
      }
    }
    rounds.push({ roundNumber: round, matches });
    
    // Вращаем массив для следующего раунда
    const fixed = arr[0];
    const rotate = arr.slice(1);
    rotate.unshift(rotate.pop());
    arr = [fixed, ...rotate];
  }
  
  return rounds;
}

/**
 * Генерация сетки для двойной олимпийской системы (double elimination)
 * @param {Array} teams - Массив команд
 * @returns {Object} Объект с верхней и нижней сетками
 */
function buildDoubleEliminationStructure(teams) {
  // Генерируем верхнюю сетку (single elimination)
  const upperBracket = buildSingleEliminationStructure(teams);
  
  // Создаем нижнюю сетку
  const lowerBracket = [];
  
  // Первый раунд нижней сетки - проигравшие из первого раунда верхней
  const firstUpperRound = upperBracket[0];
  if (firstUpperRound) {
    const lowerRound1 = {
      roundNumber: 1,
      matches: []
    };
    
    // Создаем матчи для проигравших из первого раунда
    for (let i = 0; i < firstUpperRound.matches.length; i += 2) {
      if (i + 1 < firstUpperRound.matches.length) {
        lowerRound1.matches.push({
          homeTeam: null, // Проигравший из матча i
          awayTeam: null, // Проигравший из матча i+1
          feedFromUpper: [i, i + 1]
        });
      }
    }
    
    if (lowerRound1.matches.length > 0) {
      lowerBracket.push(lowerRound1);
    }
  }
  
  // Последующие раунды нижней сетки
  for (let round = 2; round <= upperBracket.length; round++) {
    const lowerRound = {
      roundNumber: round,
      matches: []
    };
    
    // Количество матчей в раунде уменьшается вдвое
    const prevLowerRound = lowerBracket[lowerBracket.length - 1];
    if (prevLowerRound) {
      for (let i = 0; i < prevLowerRound.matches.length; i += 2) {
        if (i + 1 < prevLowerRound.matches.length) {
          lowerRound.matches.push({
            homeTeam: null, // Победитель из матча i
            awayTeam: null, // Победитель из матча i+1
            feedFromLower: [i, i + 1]
          });
        }
      }
    }
    
    if (lowerRound.matches.length > 0) {
      lowerBracket.push(lowerRound);
    }
  }
  
  // Гранд-финал: победитель верхней сетки vs победитель нижней сетки
  const grandFinal = {
    roundNumber: 1,
    phase: 'FINAL',
    matches: [{
      homeTeam: null, // Победитель верхней сетки
      awayTeam: null, // Победитель нижней сетки
      isGrandFinal: true
    }]
  };
  
  return {
    upperBracket,
    lowerBracket,
    grandFinal
  };
}

/**
 * Получение названия раунда
 * @param {number} round - Номер раунда
 * @param {number} totalRounds - Общее количество раундов
 * @returns {string} Название раунда
 */
function getRoundName(round, totalRounds) {
  if (round === totalRounds) return 'Финал';
  if (round === totalRounds - 1) return 'Полуфинал';
  if (round === totalRounds - 2) return 'Четвертьфинал';
  return `Раунд ${round}`;
}

/**
 * Расчет количества раундов для заданного количества команд
 * @param {number} teamCount - Количество команд
 * @returns {number} Количество раундов
 */
function calculateTotalRounds(teamCount) {
  return Math.ceil(Math.log2(teamCount));
}

/**
 * Проверка, является ли количество команд допустимым для турнирной сетки
 * @param {number} teamCount - Количество команд
 * @returns {boolean} true, если количество команд допустимо
 */
function isValidTeamCount(teamCount) {
  return [4, 8, 16, 32].includes(teamCount);
}

/**
 * Генерация сетки турнира в зависимости от формата
 * @param {string} format - Формат турнира (SINGLE_ELIMINATION, DOUBLE_ELIMINATION, ROUND_ROBIN)
 * @param {Array} teams - Массив команд
 * @returns {Object} Сгенерированная сетка
 */
function generateTournamentBracket(format, teams) {
  const shuffledTeams = fisherYatesShuffle([...teams]);
  
  switch (format) {
    case 'SINGLE_ELIMINATION':
      return {
        format: 'SINGLE_ELIMINATION',
        rounds: buildSingleEliminationStructure(shuffledTeams),
        totalRounds: calculateTotalRounds(shuffledTeams.length)
      };
      
    case 'DOUBLE_ELIMINATION':
      const doubleElim = buildDoubleEliminationStructure(shuffledTeams);
      return {
        format: 'DOUBLE_ELIMINATION',
        upperBracket: doubleElim.upperBracket,
        lowerBracket: doubleElim.lowerBracket,
        grandFinal: doubleElim.grandFinal,
        totalRounds: calculateTotalRounds(shuffledTeams.length)
      };
      
    case 'ROUND_ROBIN':
      return {
        format: 'ROUND_ROBIN',
        rounds: buildRoundRobinSchedule(shuffledTeams),
        totalRounds: shuffledTeams.length - 1
      };
      
    default:
      throw new Error(`Неизвестный формат турнира: ${format}`);
  }
}

/**
 * Визуализация турнирной сетки в текстовом виде (для отладки)
 * @param {Object} bracket - Сгенерированная сетка
 * @returns {string} Текстовая визуализация
 */
function visualizeBracket(bracket) {
  let result = `Турнирная сетка (${bracket.format})\n`;
  result += '='.repeat(50) + '\n';
  
  if (bracket.format === 'SINGLE_ELIMINATION') {
    for (const round of bracket.rounds) {
      result += `\n${getRoundName(round.roundNumber, bracket.totalRounds)}:\n`;
      for (let i = 0; i < round.matches.length; i++) {
        const match = round.matches[i];
        const home = match.homeTeam?.name || 'TBD';
        const away = match.awayTeam?.name || 'TBD';
        result += `  ${i + 1}. ${home} vs ${away}\n`;
      }
    }
  } else if (bracket.format === 'DOUBLE_ELIMINATION') {
    result += '\nВерхняя сетка:\n';
    for (const round of bracket.upperBracket) {
      result += `\nРаунд ${round.roundNumber}:\n`;
      for (let i = 0; i < round.matches.length; i++) {
        const match = round.matches[i];
        const home = match.homeTeam?.name || 'TBD';
        const away = match.awayTeam?.name || 'TBD';
        result += `  ${i + 1}. ${home} vs ${away}\n`;
      }
    }
    
    result += '\nНижняя сетка:\n';
    for (const round of bracket.lowerBracket) {
      result += `\nРаунд ${round.roundNumber}:\n`;
      for (let i = 0; i < round.matches.length; i++) {
        const match = round.matches[i];
        const home = match.homeTeam?.name || 'TBD';
        const away = match.awayTeam?.name || 'TBD';
        result += `  ${i + 1}. ${home} vs ${away}\n`;
      }
    }
    
    if (bracket.grandFinal) {
      result += '\nГранд-финал:\n';
      const match = bracket.grandFinal.matches[0];
      const home = match.homeTeam?.name || 'Победитель верхней сетки';
      const away = match.awayTeam?.name || 'Победитель нижней сетки';
      result += `  ${home} vs ${away}\n`;
    }
  } else if (bracket.format === 'ROUND_ROBIN') {
    result += '\nКруговой турнир:\n';
    for (const round of bracket.rounds) {
      result += `\nТур ${round.roundNumber}:\n`;
      for (let i = 0; i < round.matches.length; i++) {
        const match = round.matches[i];
        const home = match.homeTeam?.name || 'TBD';
        const away = match.awayTeam?.name || 'TBD';
        result += `  ${i + 1}. ${home} vs ${away}\n`;
      }
    }
  }
  
  return result;
}

module.exports = {
  fisherYatesShuffle,
  buildSingleEliminationStructure,
  buildRoundRobinSchedule,
  buildDoubleEliminationStructure,
  getRoundName,
  calculateTotalRounds,
  isValidTeamCount,
  generateTournamentBracket,
  visualizeBracket
};