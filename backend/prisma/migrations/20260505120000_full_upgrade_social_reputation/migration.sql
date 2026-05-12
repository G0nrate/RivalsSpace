-- AlterEnum NotificationType (ignore if re-run: duplicate_object)
ALTER TYPE "NotificationType" ADD VALUE 'MATCH_REMINDER';
ALTER TYPE "NotificationType" ADD VALUE 'ACHIEVEMENT';
ALTER TYPE "NotificationType" ADD VALUE 'SOCIAL';

-- CreateEnum
CREATE TYPE "ReactionType" AS ENUM ('LIKE', 'CLAP', 'FIRE');

-- AlterTable
ALTER TABLE "Team" ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "TournamentMatch" ADD COLUMN IF NOT EXISTS "bracketSlot" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS "TournamentMatch_tournamentId_round_bracketSlot_idx" ON "TournamentMatch"("tournamentId", "round", "bracketSlot");

-- CreateTable
CREATE TABLE "UserReputation" (
    "userId" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 1,
    "streakDays" INTEGER NOT NULL DEFAULT 0,
    "lastStreakAt" TIMESTAMP(3),

    CONSTRAINT "UserReputation_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "xpReward" INTEGER NOT NULL DEFAULT 25,

    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Achievement_code_key" ON "Achievement"("code");

CREATE TABLE "UserAchievement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserAchievement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserAchievement_userId_achievementId_key" ON "UserAchievement"("userId", "achievementId");

CREATE TABLE "ActivityComment" (
    "id" TEXT NOT NULL,
    "matchId" TEXT,
    "tournamentId" TEXT,
    "userId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityComment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ActivityComment_matchId_createdAt_idx" ON "ActivityComment"("matchId", "createdAt");
CREATE INDEX "ActivityComment_tournamentId_createdAt_idx" ON "ActivityComment"("tournamentId", "createdAt");

CREATE TABLE "ActivityReaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ReactionType" NOT NULL,
    "targetKind" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,

    CONSTRAINT "ActivityReaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ActivityReaction_userId_targetKind_targetId_type_key" ON "ActivityReaction"("userId", "targetKind", "targetId", "type");
CREATE INDEX "ActivityReaction_targetKind_targetId_idx" ON "ActivityReaction"("targetKind", "targetId");

CREATE TABLE "UserFollow" (
    "id" TEXT NOT NULL,
    "followerId" TEXT NOT NULL,
    "followingUserId" TEXT,
    "followingTeamId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserFollow_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserFollow_followerId_followingUserId_key" ON "UserFollow"("followerId", "followingUserId");
CREATE UNIQUE INDEX "UserFollow_followerId_followingTeamId_key" ON "UserFollow"("followerId", "followingTeamId");

CREATE TABLE "MatchReminderSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchReminderSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MatchReminderSubscription_userId_matchId_key" ON "MatchReminderSubscription"("userId", "matchId");

CREATE TABLE "MatchReminderSent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchReminderSent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MatchReminderSent_userId_matchId_kind_key" ON "MatchReminderSent"("userId", "matchId", "kind");
CREATE INDEX "MatchReminderSent_matchId_idx" ON "MatchReminderSent"("matchId");

-- AddForeignKey
ALTER TABLE "UserReputation" ADD CONSTRAINT "UserReputation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_achievementId_fkey" FOREIGN KEY ("achievementId") REFERENCES "Achievement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ActivityComment" ADD CONSTRAINT "ActivityComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActivityComment" ADD CONSTRAINT "ActivityComment_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActivityComment" ADD CONSTRAINT "ActivityComment_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ActivityReaction" ADD CONSTRAINT "ActivityReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserFollow" ADD CONSTRAINT "UserFollow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserFollow" ADD CONSTRAINT "UserFollow_followingUserId_fkey" FOREIGN KEY ("followingUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserFollow" ADD CONSTRAINT "UserFollow_followingTeamId_fkey" FOREIGN KEY ("followingTeamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MatchReminderSubscription" ADD CONSTRAINT "MatchReminderSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchReminderSubscription" ADD CONSTRAINT "MatchReminderSubscription_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
