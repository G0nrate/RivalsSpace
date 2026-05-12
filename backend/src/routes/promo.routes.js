/**
 * Маршруты промокодов.
 * Промокоды хранятся в памяти + в JSON-файле для переживания рестарта сервера.
 */
const { Router } = require('express');
const path = require('path');
const fs = require('fs/promises');
const prisma = require('../utils/prisma');
const { authenticate } = require('../middleware/auth.middleware');
const { requireAdmin } = require('../middleware/role.middleware');
const { AppError } = require('../middleware/error.middleware');

const router = Router();

// Map: code -> { amount, usedBy: Set<userId>, maxUses, createdAt }
const promoCodes = new Map();
const promoStoragePath = path.resolve(__dirname, '../../data/promo-codes.json');
let promoLoaded = false;

function serializePromoCodes() {
  const rows = [];
  for (const [code, data] of promoCodes) {
    rows.push({
      code,
      amount: data.amount,
      maxUses: data.maxUses,
      createdAt: data.createdAt instanceof Date ? data.createdAt.toISOString() : new Date().toISOString(),
      usedBy: [...data.usedBy],
    });
  }
  return rows;
}

async function persistPromoCodes() {
  const payload = JSON.stringify(serializePromoCodes(), null, 2);
  await fs.mkdir(path.dirname(promoStoragePath), { recursive: true });
  await fs.writeFile(promoStoragePath, payload, 'utf8');
}

async function loadPromoCodes() {
  if (promoLoaded) return;
  try {
    const raw = await fs.readFile(promoStoragePath, 'utf8');
    const rows = JSON.parse(raw);
    if (Array.isArray(rows)) {
      for (const row of rows) {
        const code = String(row?.code || '').toUpperCase().trim();
        if (!code) continue;
        promoCodes.set(code, {
          amount: Number(row?.amount) || 0,
          maxUses: Number(row?.maxUses) || 1,
          createdAt: row?.createdAt ? new Date(row.createdAt) : new Date(),
          usedBy: new Set(Array.isArray(row?.usedBy) ? row.usedBy : []),
        });
      }
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
  promoLoaded = true;
}

async function ensurePromoLoaded() {
  if (!promoLoaded) await loadPromoCodes();
}

/** POST /api/promo/create — создать промокод (только админ) */
router.post('/create', authenticate, requireAdmin, async (req, res, next) => {
  try {
    await ensurePromoLoaded();
    const { code, amount, maxUses = 1 } = req.body;
    if (!code || !amount || amount <= 0) throw new AppError('code и amount обязательны', 'VALIDATION_ERROR');
    if (promoCodes.has(code.toUpperCase())) throw new AppError('Промокод уже существует', 'VALIDATION_ERROR');

    promoCodes.set(code.toUpperCase(), { amount: parseFloat(amount), usedBy: new Set(), maxUses: parseInt(maxUses), createdAt: new Date() });
    await persistPromoCodes();
    res.status(201).json({ message: `Промокод ${code.toUpperCase()} создан на ${amount} BYN` });
  } catch (err) { next(err); }
});

/** GET /api/promo/list — список промокодов (только админ) */
router.get('/list', authenticate, requireAdmin, async (req, res, next) => {
  try {
    await ensurePromoLoaded();
  const list = [];
  for (const [code, data] of promoCodes) {
    list.push({ code, amount: data.amount, uses: data.usedBy.size, maxUses: data.maxUses, createdAt: data.createdAt });
  }
  res.json(list);
  } catch (err) { next(err); }
});

/** DELETE /api/promo/:code — удалить промокод (только админ) */
router.delete('/:code', authenticate, requireAdmin, async (req, res, next) => {
  try {
    await ensurePromoLoaded();
    const code = req.params.code.toUpperCase();
    if (!promoCodes.has(code)) throw new AppError('Промокод не найден', 'NOT_FOUND');
    promoCodes.delete(code);
    await persistPromoCodes();
    res.json({ message: 'Промокод удалён' });
  } catch (err) { next(err); }
});

/** POST /api/promo/apply — применить промокод */
router.post('/apply', authenticate, async (req, res, next) => {
  try {
    await ensurePromoLoaded();
    const { code } = req.body;
    if (!code) throw new AppError('Введите промокод', 'VALIDATION_ERROR');

    const promo = promoCodes.get(code.toUpperCase());
    if (!promo) throw new AppError('Промокод не найден или истёк', 'NOT_FOUND');
    if (promo.usedBy.has(req.user.id)) throw new AppError('Вы уже использовали этот промокод', 'VALIDATION_ERROR');
    if (promo.usedBy.size >= promo.maxUses) throw new AppError('Промокод исчерпан', 'VALIDATION_ERROR');

    promo.usedBy.add(req.user.id);
    await persistPromoCodes();

    // Зачисляем баланс
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const balanceBefore = user.balance;
    const balanceAfter = balanceBefore + promo.amount;

    await prisma.$transaction([
      prisma.user.update({ where: { id: req.user.id }, data: { balance: balanceAfter } }),
      prisma.transaction.create({
        data: {
          userId: req.user.id, type: 'PROMO', amount: promo.amount,
          balanceBefore, balanceAfter, status: 'COMPLETED',
          description: `Промокод ${code.toUpperCase()}`,
        },
      }),
    ]);

    res.json({ message: `Промокод применён! Начислено ${promo.amount} BYN`, balance: balanceAfter });
  } catch (err) { next(err); }
});

module.exports = router;
