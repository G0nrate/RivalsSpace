/**
 * Singleton-экземпляр Prisma клиента.
 * Используется во всём приложении для работы с базой данных.
 */
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

module.exports = prisma;
