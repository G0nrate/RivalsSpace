/**
 * Скрипт нагрузочного тестирования
 * Использует встроенные модули http/https для простого тестирования
 */

const http = require('http');
const https = require('https');
const { URL } = require('url');
const fs = require('fs');
const path = require('path');

// Конфигурация тестирования
const CONFIG = {
  baseUrl: 'https://localhost:8080',
  endpoints: [
    '/api/tournaments',
    '/api/cities',
    '/api/health'
  ],
  users: [50, 100, 200],
  duration: 60, // секунд на каждый уровень нагрузки
  resultsFile: 'load-test-results.json'
};

class LoadTester {
  constructor() {
    this.results = {
      startTime: new Date().toISOString(),
      tests: []
    };
  }

  async testEndpoint(endpoint, concurrentUsers) {
    return new Promise((resolve) => {
      const startTime = Date.now();
      let completed = 0;
      let errors = 0;
      const responseTimes = [];
      
      console.log(`\nТестирование ${endpoint} с ${concurrentUsers} пользователями...`);
      
      for (let i = 0; i < concurrentUsers; i++) {
        setTimeout(() => {
          const requestStart = Date.now();
          const url = new URL(endpoint, CONFIG.baseUrl);
          const client = url.protocol === 'https:' ? https : http;
          const requestOptions = {
            hostname: url.hostname,
            port: url.port || (url.protocol === 'https:' ? 443 : 80),
            path: `${url.pathname}${url.search}`,
            method: 'GET',
          };
          // Для локального dev TLS (mkcert/self-signed) отключаем проверку цепочки.
          if (url.protocol === 'https:') {
            requestOptions.rejectUnauthorized = false;
          }

          const req = client.request(requestOptions, (res) => {
            const responseTime = Date.now() - requestStart;
            responseTimes.push(responseTime);
            
            res.on('data', () => {});
            res.on('end', () => {
              completed++;
              if (completed === concurrentUsers) {
                const totalTime = Date.now() - startTime;
                const avgTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
                const maxTime = Math.max(...responseTimes);
                const reqPerSec = (completed / (totalTime / 1000)).toFixed(2);
                
                const result = {
                  endpoint,
                  users: concurrentUsers,
                  totalTime: `${totalTime}ms`,
                  averageTime: `${avgTime.toFixed(2)}ms`,
                  maxTime: `${maxTime}ms`,
                  requestsPerSecond: reqPerSec,
                  completed,
                  errors,
                  errorRate: `${((errors / concurrentUsers) * 100).toFixed(2)}%`
                };
                
                console.log(`Результаты для ${endpoint}:`);
                console.log(`  Среднее время: ${result.averageTime}`);
                console.log(`  Макс. время: ${result.maxTime}`);
                console.log(`  Запросов/сек: ${result.requestsPerSecond}`);
                console.log(`  Ошибок: ${errors} (${result.errorRate})`);
                
                resolve(result);
              }
            });
          });
          
          req.on('error', (err) => {
            console.error(`Ошибка запроса к ${endpoint}:`, err.message);
            errors++;
            completed++;
            
            if (completed === concurrentUsers) {
              resolve({
                endpoint,
                users: concurrentUsers,
                error: err.message,
                completed,
                errors
              });
            }
          });
          
          req.setTimeout(10000, () => {
            req.destroy();
            errors++;
            completed++;
          });
          
          req.end();
        }, Math.random() * 1000); // Случайная задержка для имитации реальных пользователей
      }
    });
  }

  async run() {
    console.log('=== НАГРУЗОЧНОЕ ТЕСТИРОВАНИЕ ===');
    console.log(`Базовый URL: ${CONFIG.baseUrl}`);
    console.log(`Дата начала: ${this.results.startTime}`);
    
    for (const userCount of CONFIG.users) {
      console.log(`\n=== Тестирование с ${userCount} пользователями ===`);
      
      for (const endpoint of CONFIG.endpoints) {
        const result = await this.testEndpoint(endpoint, userCount);
        this.results.tests.push(result);
        
        // Сохраняем промежуточные результаты
        this.saveResults();
        
        // Пауза между тестами
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    this.results.endTime = new Date().toISOString();
    this.saveResults();
    this.generateReport();
  }

  saveResults() {
    const filePath = path.join(__dirname, CONFIG.resultsFile);
    fs.writeFileSync(filePath, JSON.stringify(this.results, null, 2));
    console.log(`Результаты сохранены в ${filePath}`);
  }

  generateReport() {
    console.log('\n=== ОТЧЕТ ПО НАГРУЗОЧНОМУ ТЕСТИРОВАНИЮ ===');
    console.log(`Период тестирования: ${this.results.startTime} - ${this.results.endTime}`);
    
    const summary = {
      byUserCount: {},
      overall: {
        totalTests: this.results.tests.length,
        totalErrors: 0,
        avgResponseTime: 0
      }
    };
    
    this.results.tests.forEach(test => {
      if (!summary.byUserCount[test.users]) {
        summary.byUserCount[test.users] = {
          tests: 0,
          errors: 0,
          totalResponseTime: 0,
          maxResponseTime: 0
        };
      }
      
      const userGroup = summary.byUserCount[test.users];
      userGroup.tests++;
      
      if (test.error) {
        userGroup.errors++;
        summary.overall.totalErrors++;
      } else {
        const avgTime = parseFloat(test.averageTime.replace('ms', ''));
        userGroup.totalResponseTime += avgTime;
        userGroup.maxResponseTime = Math.max(userGroup.maxResponseTime, parseFloat(test.maxTime.replace('ms', '')));
        summary.overall.avgResponseTime += avgTime;
      }
    });
    
    // Вычисляем средние значения
    Object.keys(summary.byUserCount).forEach(userCount => {
      const group = summary.byUserCount[userCount];
      const successfulTests = group.tests - group.errors;
      if (successfulTests > 0) {
        group.avgResponseTime = (group.totalResponseTime / successfulTests).toFixed(2);
      }
    });
    
    if (summary.overall.totalTests - summary.overall.totalErrors > 0) {
      summary.overall.avgResponseTime = (summary.overall.avgResponseTime / (summary.overall.totalTests - summary.overall.totalErrors)).toFixed(2);
    }
    
    console.log('\nРезультаты по количеству пользователей:');
    console.log('Пользователи | Тесты | Ошибки | Ср. время (мс) | Макс. время (мс)');
    console.log('------------|-------|--------|----------------|-----------------');
    
    Object.keys(summary.byUserCount).sort((a, b) => a - b).forEach(userCount => {
      const group = summary.byUserCount[userCount];
      console.log(`${userCount.toString().padStart(11)} | ${group.tests.toString().padStart(5)} | ${group.errors.toString().padStart(6)} | ${group.avgResponseTime?.toString().padStart(14) || 'N/A'} | ${group.maxResponseTime.toString().padStart(15)}`);
    });
    
    console.log('\nОбщая статистика:');
    console.log(`Всего тестов: ${summary.overall.totalTests}`);
    console.log(`Всего ошибок: ${summary.overall.totalErrors}`);
    console.log(`Среднее время ответа: ${summary.overall.avgResponseTime}ms`);
    
    // Сохраняем отчет
    const reportPath = path.join(__dirname, 'load-test-report.md');
    const report = this.generateMarkdownReport(summary);
    fs.writeFileSync(reportPath, report);
    console.log(`\nПолный отчет сохранен в ${reportPath}`);
  }

  generateMarkdownReport(summary) {
    let report = `# Отчет по нагрузочному тестированию\n\n`;
    report += `**Дата тестирования:** ${new Date().toLocaleString('ru-RU')}\n`;
    report += `**Целевой сервер:** ${CONFIG.baseUrl}\n`;
    report += `**Период тестирования:** ${this.results.startTime} - ${this.results.endTime}\n\n`;
    
    report += `## Результаты тестирования\n\n`;
    report += `| Пользователи | Тесты | Ошибки | Среднее время (мс) | Макс. время (мс) |\n`;
    report += `|--------------|-------|--------|-------------------|------------------|\n`;
    
    Object.keys(summary.byUserCount).sort((a, b) => a - b).forEach(userCount => {
      const group = summary.byUserCount[userCount];
      report += `| ${userCount} | ${group.tests} | ${group.errors} | ${group.avgResponseTime || 'N/A'} | ${group.maxResponseTime} |\n`;
    });
    
    report += `\n## Общая статистика\n\n`;
    report += `- Всего тестов: ${summary.overall.totalTests}\n`;
    report += `- Всего ошибок: ${summary.overall.totalErrors}\n`;
    report += `- Среднее время ответа: ${summary.overall.avgResponseTime}ms\n`;
    
    report += `\n## Тестируемые эндпоинты\n\n`;
    CONFIG.endpoints.forEach(endpoint => {
      report += `- ${endpoint}\n`;
    });
    
    report += `\n## Выводы\n\n`;
    
    // Анализ результатов
    const userCounts = Object.keys(summary.byUserCount).map(Number).sort((a, b) => a - b);
    const lastTest = userCounts[userCounts.length - 1];
    const lastGroup = summary.byUserCount[lastTest];
    
    if (lastGroup.errors === 0) {
      report += `✅ Система стабильно работает при нагрузке до ${lastTest} пользователей.\n`;
    } else if (lastGroup.errors / lastGroup.tests < 0.05) {
      report += `⚠️ Система работает с незначительными ошибками (${((lastGroup.errors / lastGroup.tests) * 100).toFixed(1)}%) при нагрузке ${lastTest} пользователей.\n`;
    } else {
      report += `❌ Система не справляется с нагрузкой ${lastTest} пользователей (${((lastGroup.errors / lastGroup.tests) * 100).toFixed(1)}% ошибок).\n`;
    }
    
    report += `\n## Рекомендации\n\n`;
    
    if (lastGroup.maxResponseTime > 1000) {
      report += `1. **Оптимизация производительности:** Максимальное время ответа превышает 1 секунду (${lastGroup.maxResponseTime}ms).\n`;
      report += `2. **Кэширование:** Рекомендуется внедрить кэширование для часто запрашиваемых данных.\n`;
    }
    
    if (lastGroup.errors > 0) {
      report += `3. **Масштабирование:** При увеличении нагрузки требуется горизонтальное масштабирование сервиса.\n`;
    }
    
    return report;
  }
}

// Запуск тестирования
if (require.main === module) {
  const tester = new LoadTester();
  tester.run().catch(console.error);
}

module.exports = LoadTester;