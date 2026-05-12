const { Router } = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const notificationService = require('../services/notification.service');

const router = Router();

// GET /api/notifications — список уведомлений пользователя
router.get('/', authenticate, async (req, res, next) => {
  try {
    const notifications = await notificationService.getUserNotifications(req.user.id);
    res.json(notifications);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/notifications/:id/read — пометить прочитанным
router.patch('/:id/read', authenticate, async (req, res, next) => {
  try {
    await notificationService.markAsRead(req.params.id, req.user.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
