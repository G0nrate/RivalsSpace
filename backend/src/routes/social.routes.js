/**
 * Социальные функции: комментарии, реакции, подписки, лента.
 */
const { Router } = require('express');
const jwt = require('jsonwebtoken');
const { authenticate } = require('../middleware/auth.middleware');
const socialService = require('../services/social.service');

const router = Router();

function optionalAuthenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET);
      req.user = { id: payload.userId, isAdmin: payload.isAdmin };
    } catch {
      req.user = null;
    }
  } else {
    req.user = null;
  }
  next();
}

/** GET /api/social/comments?matchId=&tournamentId=&cursor= */
router.get('/comments', async (req, res, next) => {
  try {
    const { matchId, tournamentId, cursor, limit } = req.query;
    const result = await socialService.listComments({
      matchId,
      tournamentId,
      cursor,
      limit: limit ? parseInt(limit, 10) : 30,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/** POST /api/social/comments */
router.post('/comments', authenticate, async (req, res, next) => {
  try {
    const comment = await socialService.addComment(req.user.id, req.body);
    res.status(201).json(comment);
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/social/comments/:id */
router.delete('/comments/:id', authenticate, async (req, res, next) => {
  try {
    await socialService.deleteComment(req.params.id, req.user.id, req.user.isAdmin);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

/** GET /api/social/reactions?targetKind=MATCH|TOURNAMENT|COMMENT&targetId= */
router.get('/reactions', optionalAuthenticate, async (req, res, next) => {
  try {
    const { targetKind, targetId } = req.query;
    if (!targetKind || !targetId) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'targetKind и targetId обязательны' });
    }
    const summary = await socialService.getReactionSummary(req.user?.id || null, targetKind, targetId);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

/** POST /api/social/reactions/toggle */
router.post('/reactions/toggle', authenticate, async (req, res, next) => {
  try {
    const { targetKind, targetId, type } = req.body;
    if (!targetKind || !targetId || !type) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'targetKind, targetId, type обязательны' });
    }
    const result = await socialService.toggleReaction(req.user.id, { targetKind, targetId, type });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/** POST /api/social/follow/user/:userId */
router.post('/follow/user/:userId', authenticate, async (req, res, next) => {
  try {
    await socialService.followUser(req.user.id, req.params.userId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/follow/user/:userId', authenticate, async (req, res, next) => {
  try {
    await socialService.unfollowUser(req.user.id, req.params.userId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** POST /api/social/follow/team/:teamId */
router.post('/follow/team/:teamId', authenticate, async (req, res, next) => {
  try {
    await socialService.followTeam(req.user.id, req.params.teamId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/follow/team/:teamId', authenticate, async (req, res, next) => {
  try {
    await socialService.unfollowTeam(req.user.id, req.params.teamId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** GET /api/social/following */
router.get('/following', authenticate, async (req, res, next) => {
  try {
    const list = await socialService.listFollowing(req.user.id);
    res.json(list);
  } catch (err) {
    next(err);
  }
});

/** GET /api/social/feed */
router.get('/feed', authenticate, async (req, res, next) => {
  try {
    const { limit } = req.query;
    const feed = await socialService.getFeed(req.user.id, limit ? parseInt(limit, 10) : 25);
    res.json(feed);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
