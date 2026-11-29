-- Reconcile drifted models/columns from earlier db push and apply AlgoForge overhaul schema

-- AlterTable User (drifted profile columns + overhaul columns)
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "bio" TEXT,
  ADD COLUMN IF NOT EXISTS "isProfilePublic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "defaultHeatmapRange" TEXT NOT NULL DEFAULT '1year',
  ADD COLUMN IF NOT EXISTS "username" TEXT,
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS "autoSyncEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "targetRole" TEXT,
  ADD COLUMN IF NOT EXISTS "targetDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "headline" TEXT,
  ADD COLUMN IF NOT EXISTS "pinnedSheetIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "showcaseConfig" JSONB,
  ADD COLUMN IF NOT EXISTS "solveStreak" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "revisionStreak" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "maxRevisionStreak" INTEGER NOT NULL DEFAULT 0;

-- AlterTable Question (userId denormalization, SM-2 SRS, complexity & pattern fields)
ALTER TABLE "Question"
  ADD COLUMN IF NOT EXISTS "userId" TEXT,
  ADD COLUMN IF NOT EXISTS "patternTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "easeFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  ADD COLUMN IF NOT EXISTS "intervalDays" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "repetitions" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lapses" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lastConfidence" INTEGER,
  ADD COLUMN IF NOT EXISTS "timeComplexity" TEXT,
  ADD COLUMN IF NOT EXISTS "spaceComplexity" TEXT;

-- Backfill Question.userId from direct Topic or SubTopic->Topic ownership
UPDATE "Question" AS q
SET "userId" = COALESCE(
  (SELECT t."userId" FROM "Topic" AS t WHERE t."id" = q."topicId"),
  (SELECT t."userId" FROM "SubTopic" AS st JOIN "Topic" AS t ON t."id" = st."topicId" WHERE st."id" = q."subTopicId")
)
WHERE q."userId" IS NULL;

-- AlterTable QuestionAttempt (drop stale duration column, add rich attempt telemetry)
ALTER TABLE "QuestionAttempt"
  DROP COLUMN IF EXISTS "duration",
  ADD COLUMN IF NOT EXISTS "durationSeconds" INTEGER,
  ADD COLUMN IF NOT EXISTS "hintsUsed" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "mistakeType" TEXT,
  ADD COLUMN IF NOT EXISTS "timeComplexity" TEXT,
  ADD COLUMN IF NOT EXISTS "spaceComplexity" TEXT,
  ADD COLUMN IF NOT EXISTS "codeSnapshot" TEXT,
  ADD COLUMN IF NOT EXISTS "language" TEXT,
  ADD COLUMN IF NOT EXISTS "isRevision" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable Tag
ALTER TABLE "Tag" ALTER COLUMN "category" SET DEFAULT 'pattern';

-- CreateTable RefreshToken (drifted)
CREATE TABLE IF NOT EXISTS "RefreshToken" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "family" TEXT,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "deviceInfo" TEXT,
    "ipAddress" TEXT,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable Sheet (drifted)
CREATE TABLE IF NOT EXISTS "Sheet" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT DEFAULT '',
    "authorId" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "cloneCount" INTEGER NOT NULL DEFAULT 0,
    "topics" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable Group (drifted)
CREATE TABLE IF NOT EXISTS "Group" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

-- CreateTable GroupMember (drifted)
CREATE TABLE IF NOT EXISTS "GroupMember" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable PlatformIntegration (drifted + overhaul sync telemetry)
CREATE TABLE IF NOT EXISTS "PlatformIntegration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "solvedCount" INTEGER NOT NULL DEFAULT 0,
    "rating" INTEGER NOT NULL DEFAULT 0,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accessToken" TEXT,
    "contributions" INTEGER NOT NULL DEFAULT 0,
    "maxRating" INTEGER NOT NULL DEFAULT 0,
    "tier" TEXT,
    "activityData" JSONB,
    "statsData" JSONB,
    "syncStatus" TEXT NOT NULL DEFAULT 'IDLE',
    "lastSyncError" TEXT,
    "circuitState" TEXT,

    CONSTRAINT "PlatformIntegration_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "PlatformIntegration"
  ADD COLUMN IF NOT EXISTS "syncStatus" TEXT NOT NULL DEFAULT 'IDLE',
  ADD COLUMN IF NOT EXISTS "lastSyncError" TEXT,
  ADD COLUMN IF NOT EXISTS "circuitState" TEXT;

-- CreateTable Notification (drifted)
CREATE TABLE IF NOT EXISTS "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'info',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "link" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable BackgroundJob
CREATE TABLE IF NOT EXISTS "BackgroundJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "jobType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "meta" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "BackgroundJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable ContestReminder
CREATE TABLE IF NOT EXISTS "ContestReminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contestId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "leadMinutes" INTEGER[] DEFAULT ARRAY[1440, 60]::INTEGER[],
    "sentOffsets" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContestReminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable StudyPath
CREATE TABLE IF NOT EXISTS "StudyPath" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "targetRole" TEXT NOT NULL,
    "targetDate" TIMESTAMP(3),
    "weeklyHours" INTEGER NOT NULL,
    "milestones" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyPath_pkey" PRIMARY KEY ("id")
);

-- CreateTable HintSession
CREATE TABLE IF NOT EXISTS "HintSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "messages" JSONB NOT NULL DEFAULT '[]',
    "maxLevelReached" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HintSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable StudyRoom
CREATE TABLE IF NOT EXISTS "StudyRoom" (
    "id" TEXT NOT NULL,
    "groupId" TEXT,
    "hostId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 60,
    "status" TEXT NOT NULL DEFAULT 'LOBBY',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "questionIds" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable StudyRoomParticipant
CREATE TABLE IF NOT EXISTS "StudyRoomParticipant" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "solvedIds" JSONB NOT NULL DEFAULT '[]',
    "score" INTEGER NOT NULL DEFAULT 0,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyRoomParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable GroupChallenge
CREATE TABLE IF NOT EXISTS "GroupChallenge" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "creatorId" TEXT,
    "title" TEXT NOT NULL,
    "metric" TEXT NOT NULL DEFAULT 'solved_count',
    "targetValue" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "sheetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable GroupActivity
CREATE TABLE IF NOT EXISTS "GroupActivity" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable RatingHistory
CREATE TABLE IF NOT EXISTS "RatingHistory" (
    "id" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "contestName" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "rank" INTEGER,
    "recordedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RatingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable DataExport
CREATE TABLE IF NOT EXISTS "DataExport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "payload" BYTEA,
    "fileName" TEXT,
    "error" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataExport_pkey" PRIMARY KEY ("id")
);

-- Indexes (standard & drifted)
CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username");

CREATE INDEX IF NOT EXISTS "Topic_userId_deletedAt_idx" ON "Topic"("userId", "deletedAt");
CREATE INDEX IF NOT EXISTS "SubTopic_topicId_deletedAt_idx" ON "SubTopic"("topicId", "deletedAt");

CREATE INDEX IF NOT EXISTS "Question_nextReviewAt_idx" ON "Question"("nextReviewAt");
CREATE INDEX IF NOT EXISTS "Question_topicId_isSolved_idx" ON "Question"("topicId", "isSolved");
CREATE INDEX IF NOT EXISTS "Question_subTopicId_isSolved_idx" ON "Question"("subTopicId", "isSolved");
CREATE INDEX IF NOT EXISTS "Question_userId_deletedAt_idx" ON "Question"("userId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Question_userId_isSolved_deletedAt_idx" ON "Question"("userId", "isSolved", "deletedAt");
CREATE INDEX IF NOT EXISTS "Question_userId_nextReviewAt_idx" ON "Question"("userId", "nextReviewAt");

-- Partial composite indexes for active (non-deleted) rows
CREATE INDEX IF NOT EXISTS "Topic_userId_active_order_idx" ON "Topic"("userId", "order") WHERE "deletedAt" IS NULL;
CREATE INDEX IF NOT EXISTS "SubTopic_topicId_active_order_idx" ON "SubTopic"("topicId", "order") WHERE "deletedAt" IS NULL;
CREATE INDEX IF NOT EXISTS "Question_topicId_active_order_idx" ON "Question"("topicId", "order") WHERE "deletedAt" IS NULL;
CREATE INDEX IF NOT EXISTS "Question_subTopicId_active_order_idx" ON "Question"("subTopicId", "order") WHERE "deletedAt" IS NULL;
CREATE INDEX IF NOT EXISTS "Question_userId_active_review_idx" ON "Question"("userId", "nextReviewAt") WHERE "deletedAt" IS NULL;
CREATE INDEX IF NOT EXISTS "Question_userId_active_solved_idx" ON "Question"("userId", "isSolved") WHERE "deletedAt" IS NULL;

DROP INDEX IF EXISTS "QuestionAttempt_userId_idx";
CREATE INDEX IF NOT EXISTS "QuestionAttempt_userId_solvedAt_idx" ON "QuestionAttempt"("userId", "solvedAt" DESC);

CREATE INDEX IF NOT EXISTS "Tag_category_idx" ON "Tag"("category");

CREATE UNIQUE INDEX IF NOT EXISTS "RefreshToken_token_key" ON "RefreshToken"("token");
CREATE INDEX IF NOT EXISTS "RefreshToken_userId_idx" ON "RefreshToken"("userId");
CREATE INDEX IF NOT EXISTS "RefreshToken_userId_family_idx" ON "RefreshToken"("userId", "family");

CREATE INDEX IF NOT EXISTS "Sheet_authorId_idx" ON "Sheet"("authorId");
CREATE INDEX IF NOT EXISTS "Sheet_isPublic_createdAt_idx" ON "Sheet"("isPublic", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "Group_inviteCode_key" ON "Group"("inviteCode");
CREATE UNIQUE INDEX IF NOT EXISTS "GroupMember_groupId_userId_key" ON "GroupMember"("groupId", "userId");

CREATE INDEX IF NOT EXISTS "PlatformIntegration_userId_idx" ON "PlatformIntegration"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "PlatformIntegration_userId_platform_key" ON "PlatformIntegration"("userId", "platform");

CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");
CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "BackgroundJob_userId_createdAt_idx" ON "BackgroundJob"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "BackgroundJob_userId_status_idx" ON "BackgroundJob"("userId", "status");

CREATE INDEX IF NOT EXISTS "ContestReminder_startTime_idx" ON "ContestReminder"("startTime");
CREATE UNIQUE INDEX IF NOT EXISTS "ContestReminder_userId_contestId_key" ON "ContestReminder"("userId", "contestId");

CREATE INDEX IF NOT EXISTS "StudyPath_userId_status_idx" ON "StudyPath"("userId", "status");
CREATE INDEX IF NOT EXISTS "HintSession_userId_questionId_idx" ON "HintSession"("userId", "questionId");

CREATE UNIQUE INDEX IF NOT EXISTS "StudyRoom_inviteCode_key" ON "StudyRoom"("inviteCode");
CREATE INDEX IF NOT EXISTS "StudyRoom_groupId_idx" ON "StudyRoom"("groupId");
CREATE INDEX IF NOT EXISTS "StudyRoom_hostId_idx" ON "StudyRoom"("hostId");
CREATE INDEX IF NOT EXISTS "StudyRoom_status_idx" ON "StudyRoom"("status");

CREATE INDEX IF NOT EXISTS "StudyRoomParticipant_userId_idx" ON "StudyRoomParticipant"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "StudyRoomParticipant_roomId_userId_key" ON "StudyRoomParticipant"("roomId", "userId");

CREATE INDEX IF NOT EXISTS "GroupChallenge_groupId_endsAt_idx" ON "GroupChallenge"("groupId", "endsAt");
CREATE INDEX IF NOT EXISTS "GroupActivity_groupId_createdAt_idx" ON "GroupActivity"("groupId", "createdAt");

CREATE INDEX IF NOT EXISTS "RatingHistory_integrationId_recordedAt_idx" ON "RatingHistory"("integrationId", "recordedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "RatingHistory_integrationId_contestName_recordedAt_key" ON "RatingHistory"("integrationId", "contestName", "recordedAt");

CREATE INDEX IF NOT EXISTS "DataExport_userId_createdAt_idx" ON "DataExport"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "DataExport_expiresAt_idx" ON "DataExport"("expiresAt");

-- Foreign Keys (idempotent guards)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Question_userId_fkey') THEN
    ALTER TABLE "Question" ADD CONSTRAINT "Question_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RefreshToken_userId_fkey') THEN
    ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Sheet_authorId_fkey') THEN
    ALTER TABLE "Sheet" ADD CONSTRAINT "Sheet_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupMember_groupId_fkey') THEN
    ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupMember_userId_fkey') THEN
    ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PlatformIntegration_userId_fkey') THEN
    ALTER TABLE "PlatformIntegration" ADD CONSTRAINT "PlatformIntegration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Notification_userId_fkey') THEN
    ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BackgroundJob_userId_fkey') THEN
    ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContestReminder_userId_fkey') THEN
    ALTER TABLE "ContestReminder" ADD CONSTRAINT "ContestReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StudyPath_userId_fkey') THEN
    ALTER TABLE "StudyPath" ADD CONSTRAINT "StudyPath_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'HintSession_userId_fkey') THEN
    ALTER TABLE "HintSession" ADD CONSTRAINT "HintSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'HintSession_questionId_fkey') THEN
    ALTER TABLE "HintSession" ADD CONSTRAINT "HintSession_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StudyRoom_groupId_fkey') THEN
    ALTER TABLE "StudyRoom" ADD CONSTRAINT "StudyRoom_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StudyRoom_hostId_fkey') THEN
    ALTER TABLE "StudyRoom" ADD CONSTRAINT "StudyRoom_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StudyRoomParticipant_roomId_fkey') THEN
    ALTER TABLE "StudyRoomParticipant" ADD CONSTRAINT "StudyRoomParticipant_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "StudyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StudyRoomParticipant_userId_fkey') THEN
    ALTER TABLE "StudyRoomParticipant" ADD CONSTRAINT "StudyRoomParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupChallenge_groupId_fkey') THEN
    ALTER TABLE "GroupChallenge" ADD CONSTRAINT "GroupChallenge_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupChallenge_creatorId_fkey') THEN
    ALTER TABLE "GroupChallenge" ADD CONSTRAINT "GroupChallenge_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupChallenge_sheetId_fkey') THEN
    ALTER TABLE "GroupChallenge" ADD CONSTRAINT "GroupChallenge_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "Sheet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupActivity_groupId_fkey') THEN
    ALTER TABLE "GroupActivity" ADD CONSTRAINT "GroupActivity_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupActivity_userId_fkey') THEN
    ALTER TABLE "GroupActivity" ADD CONSTRAINT "GroupActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RatingHistory_integrationId_fkey') THEN
    ALTER TABLE "RatingHistory" ADD CONSTRAINT "RatingHistory_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "PlatformIntegration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DataExport_userId_fkey') THEN
    ALTER TABLE "DataExport" ADD CONSTRAINT "DataExport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
