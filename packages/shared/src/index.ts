import { z } from 'zod';

const uuid = z.guid('Invalid UUID');
const cuid = z.cuid('Invalid CUID');
export const entityId = z.union([uuid, cuid]);

export const safeHttpUrl = z
  .string()
  .trim()
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, { message: 'URL must start with http:// or https://' });

const normalizedEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Invalid email address'));

const strictUsername = z
  .string()
  .trim()
  .regex(
    /^[a-zA-Z0-9_-]{3,30}$/,
    'Username must be 3-30 characters and contain only letters, numbers, underscores, or hyphens'
  );

export const QUESTION_PLATFORMS = [
  'leetcode',
  'gfg',
  'geeksforgeeks',
  'codeforces',
  'atcoder',
  'codechef',
  'codestudio',
  'hackerrank',
  'interviewbit',
  'ninjas',
  'other',
] as const;

export const INTEGRATION_PLATFORMS = [
  'leetcode',
  'gfg',
  'codeforces',
  'atcoder',
  'codechef',
  'github',
  'codestudio',
  'hackerrank',
  'interviewbit',
  'ninjas',
  'other',
] as const;

export const ALL_PLATFORMS = [
  'leetcode',
  'gfg',
  'geeksforgeeks',
  'codeforces',
  'atcoder',
  'codechef',
  'github',
  'codestudio',
  'hackerrank',
  'interviewbit',
  'ninjas',
  'other',
] as const;

export const questionPlatformSchema = z.enum(QUESTION_PLATFORMS);
export const integrationPlatformSchema = z.enum(INTEGRATION_PLATFORMS);
export const platformSchema = z.enum(ALL_PLATFORMS);

export type QuestionPlatform = z.infer<typeof questionPlatformSchema>;
export type IntegrationPlatform = z.infer<typeof integrationPlatformSchema>;
export type Platform = z.infer<typeof platformSchema>;

// Param Validation Schemas
export const topicIdParamSchema = z.object({
  params: z.object({
    topicId: entityId,
  }),
});

export const subTopicIdParamSchema = z.object({
  params: z.object({
    subTopicId: entityId,
    topicId: entityId.optional(),
  }),
});

export const questionIdParamSchema = z.object({
  params: z.object({
    questionId: entityId,
    topicId: entityId.optional(),
    subTopicId: entityId.or(z.literal('null')).optional(),
  }),
});

export const idParamSchema = z.object({
  params: z.object({
    id: entityId,
  }),
});

// Auth Schemas
export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    email: normalizedEmail,
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[a-zA-Z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: normalizedEmail,
    password: z.string().min(1),
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];

// Topic Schemas
export const createTopicSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(1000).optional(),
  }),
});

export const updateTopicSchema = z.object({
  params: z.object({ topicId: entityId }),
  body: z.object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(1000).optional(),
    status: z.enum(['Pending', 'In Progress', 'Completed']).optional(),
  }),
});

export const reorderTopicsSchema = z.object({
  body: z.object({
    orderedIds: z.array(entityId).min(1),
  }),
});

export type CreateTopicInput = z.infer<typeof createTopicSchema>['body'];
export type UpdateTopicInput = z.infer<typeof updateTopicSchema>['body'];

// SubTopic Schemas
export const createSubTopicSchema = z.object({
  params: z.object({
    topicId: entityId,
  }),
  body: z.object({
    title: z.string().trim().min(1).max(200),
  }),
});

export const updateSubTopicSchema = z.object({
  params: z.object({
    subTopicId: entityId,
    topicId: entityId.optional(),
  }),
  body: z.object({
    title: z.string().trim().min(1).max(200).optional(),
  }),
});

export const reorderSubTopicsSchema = z.object({
  params: z.object({
    topicId: entityId.optional(),
  }).optional(),
  body: z.object({
    orderedIds: z.array(entityId).min(1),
  }),
});

export type CreateSubTopicInput = z.infer<typeof createSubTopicSchema>['body'];
export type UpdateSubTopicInput = z.infer<typeof updateSubTopicSchema>['body'];

// Question Schemas
const optionalSafeUrl = z.union([safeHttpUrl, z.literal(''), z.literal('#')]).nullable().optional();

export const createQuestionSchema = z.object({
  params: z.object({
    topicId: entityId,
    subTopicId: entityId.or(z.literal('null')).optional(),
  }),
  body: z.object({
    title: z.string().trim().min(1).max(500),
    difficulty: z.enum(['Basic', 'Easy', 'Medium', 'Hard']).optional(),
    problemUrl: optionalSafeUrl,
    platform: questionPlatformSchema.optional(),
    resource: optionalSafeUrl,
    companyTags: z.array(z.string().trim().max(50)).max(20).optional(),
    patternTags: z.array(z.string().trim().max(50)).max(20).optional(),
    timeComplexity: z.string().max(100).nullable().optional(),
    spaceComplexity: z.string().max(100).nullable().optional(),
    notes: z.string().max(20000).optional(),
    isStarred: z.boolean().optional(),
  }),
});

export const structuredNotesSchema = z.object({
  approach: z.string().max(10000).optional(),
  edgeCases: z.string().max(5000).optional(),
  complexity: z.string().max(2000).optional(),
});

export type StructuredNotes = z.infer<typeof structuredNotesSchema>;

export const updateNotesSchema = z.object({
  params: z.object({ questionId: entityId }),
  body: z
    .object({
      notes: z.union([z.string().max(20000), structuredNotesSchema]).optional(),
      approach: z.string().max(10000).optional(),
      edgeCases: z.string().max(5000).optional(),
      complexity: z.string().max(2000).optional(),
    })
    .refine(
      (data) =>
        data.notes !== undefined ||
        data.approach !== undefined ||
        data.edgeCases !== undefined ||
        data.complexity !== undefined,
      { message: 'Notes or structured note sections are required' }
    ),
});

export const updateQuestionSchema = z.object({
  params: z.object({ questionId: entityId }),
  body: z.object({
    title: z.string().trim().min(1).max(500).optional(),
    difficulty: z.enum(['Basic', 'Easy', 'Medium', 'Hard']).optional(),
    problemUrl: optionalSafeUrl,
    platform: questionPlatformSchema.optional(),
    resource: optionalSafeUrl,
    companyTags: z.array(z.string().trim().max(50)).max(20).optional(),
    patternTags: z.array(z.string().trim().max(50)).max(20).optional(),
    timeComplexity: z.string().max(100).nullable().optional(),
    spaceComplexity: z.string().max(100).nullable().optional(),
    notes: z.string().max(20000).optional(),
    isStarred: z.boolean().optional(),
    expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
  }),
});

export const mistakeTypeEnum = z.enum([
  'CONCEPT_GAP',
  'EDGE_CASE',
  'IMPLEMENTATION_BUG',
  'TLE',
  'MLE',
  'SYNTAX',
  'OTHER',
]);
export type MistakeType = z.infer<typeof mistakeTypeEnum>;

export const createAttemptSchema = z.object({
  params: z.object({ questionId: entityId }),
  body: z.object({
    confidence: z.number().int().min(1).max(5).optional(),
    durationSeconds: z.number().int().min(0).max(86400).optional(),
    hintsUsed: z.number().int().min(0).max(10).optional().default(0),
    mistakeType: mistakeTypeEnum.nullable().optional(),
    timeComplexity: z.string().max(100).nullable().optional(),
    spaceComplexity: z.string().max(100).nullable().optional(),
    codeSnapshot: z.string().max(50000).nullable().optional(),
    language: z.string().max(50).nullable().optional(),
    isRevision: z.boolean().optional().default(false),
  }),
});

export const addAttemptSchema = createAttemptSchema;

export const reorderQuestionsSchema = z.object({
  params: z.object({
    topicId: entityId.optional(),
    subTopicId: entityId.optional(),
  }).optional(),
  body: z.object({
    orderedIds: z.array(entityId).min(1),
  }),
});

export type CreateQuestionInput = z.infer<typeof createQuestionSchema>['body'];
export type UpdateNotesInput = z.infer<typeof updateNotesSchema>['body'];
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>['body'];
export type CreateAttemptInput = z.input<typeof createAttemptSchema>['body'];
export type AddAttemptInput = CreateAttemptInput;
export type ReorderQuestionsInput = z.infer<typeof reorderQuestionsSchema>['body'];

// Shared Types
export interface QuestionAttempt {
  id: string;
  solvedAt: string | Date;
  confidence?: number | null;
  durationSeconds?: number | null;
  hintsUsed?: number;
  mistakeType?: MistakeType | string | null;
  timeComplexity?: string | null;
  spaceComplexity?: string | null;
  codeSnapshot?: string | null;
  language?: string | null;
  isRevision?: boolean;
  questionId: string;
  userId: string;
}

export interface Question {
  id: string;
  title: string;
  isSolved: boolean;
  difficulty?: string;
  order?: number;
  problemUrl?: string;
  platform?: string;
  resource?: string;
  companyTags?: string[];
  patternTags?: string[];
  isStarred?: boolean;
  notes?: string;
  userId?: string | null;
  topicId?: string | null;
  subTopicId?: string | null;
  attemptCount?: number;
  lastAttemptedAt?: string | Date | null;
  nextReviewAt?: string | Date | null;
  easeFactor?: number;
  intervalDays?: number;
  repetitions?: number;
  lapses?: number;
  lastConfidence?: number | null;
  timeComplexity?: string | null;
  spaceComplexity?: string | null;
  deletedAt?: string | Date | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface SubTopic {
  id: string;
  title: string;
  order?: number;
  topicId?: string;
  deletedAt?: string | Date | null;
  questions?: Question[];
}

export interface Topic {
  id: string;
  title: string;
  description?: string;
  order?: number;
  status?: string;
  userId?: string;
  deletedAt?: string | Date | null;
  subTopics?: SubTopic[];
  questions?: Question[];
}

// Profile & Preferences Schemas
export const updateProfileSchema = z.object({
  body: z.object({
    username: strictUsername.optional(),
    bio: z.string().max(500).optional(),
    avatarUrl: z.union([safeHttpUrl, z.literal('')]).optional(),
    isProfilePublic: z.boolean().optional(),
    defaultHeatmapRange: z.string().optional(),
    headline: z.string().max(160).nullable().optional(),
    pinnedSheetIds: z.array(entityId).max(6).optional(),
    targetRole: z.string().max(150).nullable().optional(),
  }),
});

export const updatePreferencesSchema = z.object({
  body: z.object({
    timezone: z.string().min(1).max(100).optional(),
    autoSyncEnabled: z.boolean().optional(),
    density: z.enum(['compact', 'comfortable']).optional(),
    defaultHeatmapRange: z.enum(['3months', '6months', '1year', 'all']).optional(),
    uiPreferences: z.record(z.string(), z.unknown()).optional(),
  }),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>['body'];
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>['body'];

// Sheet Schemas
export const publishSheetSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(1000).optional(),
    isPublic: z.boolean().optional(),
  }),
});

export const selectiveCloneSchema = z.object({
  params: z.object({ id: entityId }),
  body: z
    .object({
      selectedTopicIndexes: z.array(z.number().int().min(0)).optional(),
    })
    .optional()
    .default({}),
});

export type PublishSheetInput = z.infer<typeof publishSheetSchema>['body'];
export type SelectiveCloneInput = z.input<typeof selectiveCloneSchema>['body'];

// Group, Challenge & Study Room Schemas
export const createGroupSchema = z.object({
  body: z.object({
    name: z.string().trim().min(3).max(100),
  }),
});

export const joinGroupSchema = z.object({
  body: z.object({
    inviteCode: z.string().trim().min(6),
  }),
});

export const createChallengeSchema = z.object({
  params: z.object({ id: entityId }),
  body: z.object({
    title: z.string().trim().min(2).max(200),
    metric: z.enum(['solved_count', 'weighted_score', 'streak_days', 'revision_count']).default('solved_count'),
    targetValue: z.number().int().min(1).max(10000),
    startsAt: z.string().datetime({ offset: true }).optional(),
    endsAt: z.string().datetime({ offset: true }),
    sheetId: entityId.optional(),
  }),
});

export const createRoomSchema = z.object({
  body: z.object({
    title: z.string().trim().min(2).max(200),
    groupId: entityId.optional(),
    durationMinutes: z.number().int().min(15).max(240).default(60),
    questionIds: z.array(entityId).min(1).max(10),
  }),
});

export const joinRoomSchema = z
  .object({
    params: z
      .object({
        code: z.string().trim().min(4).max(32),
      })
      .optional(),
    body: z
      .object({
        inviteCode: z.string().trim().min(4).max(32).optional(),
      })
      .optional(),
  })
  .refine((data) => Boolean(data.params?.code || data.body?.inviteCode), {
    message: 'Invite code is required',
  });

export type CreateGroupInput = z.infer<typeof createGroupSchema>['body'];
export type JoinGroupInput = z.infer<typeof joinGroupSchema>['body'];
export type CreateChallengeInput = z.input<typeof createChallengeSchema>['body'];
export type CreateRoomInput = z.input<typeof createRoomSchema>['body'];
export type JoinRoomInput = z.input<typeof joinRoomSchema>;

// Integration & Contest Schemas
export const linkIntegrationSchema = z.object({
  body: z.object({
    platform: integrationPlatformSchema,
    username: z.string().trim().min(1).max(100),
    accessToken: z.string().max(500).optional(),
  }),
});

export const contestReminderSchema = z.object({
  params: z.object({ id: z.string().min(1).max(200) }),
  body: z.object({
    platform: z.string().trim().min(1).max(50),
    title: z.string().trim().min(1).max(300),
    startTime: z.string().datetime({ offset: true }),
    leadMinutes: z.array(z.number().int().min(5).max(10080)).min(1).max(5).default([1440, 60]),
  }),
});

export type LinkIntegrationInput = z.infer<typeof linkIntegrationSchema>['body'];
export type ContestReminderInput = z.input<typeof contestReminderSchema>['body'];

// Trash Schemas
export const trashActionSchema = z.object({
  params: z.object({ id: entityId }).optional(),
  body: z.object({
    type: z.enum(['topic', 'subtopic', 'question']),
  }),
});

export type TrashActionInput = z.infer<typeof trashActionSchema>['body'];

// Settings Schemas
export const updateEmailSchema = z.object({
  body: z.object({
    email: normalizedEmail,
    currentPassword: z.string().min(1).optional(),
  }),
});

export const updatePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[a-zA-Z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
  }),
});

export type UpdateEmailInput = z.infer<typeof updateEmailSchema>['body'];
export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>['body'];

// AI & Study Path Schemas
const hintLevelValue = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export const socraticHintSchema = z.object({
  body: z
    .object({
      questionId: entityId,
      level: hintLevelValue.optional(),
      hintLevel: hintLevelValue.optional(),
      userCode: z.string().max(20000).optional(),
      currentApproach: z.string().max(2000).optional(),
      language: z.string().max(50).optional(),
      sessionId: entityId.optional(),
    })
    .refine((data) => data.level !== undefined || data.hintLevel !== undefined, {
      message: 'Hint level (1, 2, or 3) is required',
    })
    .transform((data) => {
      const resolved = (data.level ?? data.hintLevel)!;
      return {
        ...data,
        level: resolved,
        hintLevel: resolved,
      };
    }),
});

export type SocraticHintInput = z.input<typeof socraticHintSchema>['body'];

export interface SocraticHintResponse {
  sessionId?: string;
  hintLevel: 1 | 2 | 3;
  levelName: 'conceptual' | 'complexity_edge_case' | 'counter_example';
  guidance: string;
  complexityTarget?: string;
  counterExample?: string;
  thoughtPrompt: string;
}

export interface AICoachPlan {
  headline: string;
  analysis: string;
  targetMinutes: number;
  contestAlert?: {
    platform: string;
    title: string;
    startTime: string;
    hoursUntil: number;
  };
  recommendations: Array<{
    type: 'review' | 'weak_area' | 'contest_prep' | 'speed_drill';
    title: string;
    reason: string;
    difficulty?: string;
    questionId?: string;
  }>;
  motivationalTip: string;
}

export const generateStudyPathSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(200).optional(),
    targetRole: z.string().trim().min(2).max(150),
    targetDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
    weeklyHours: z.number().min(1).max(80),
  }),
});

export type GenerateStudyPathInput = z.infer<typeof generateStudyPathSchema>['body'];

// Sheet Agent, Generation & Import/Export Schemas
export const generatedQuestionSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(500),
  difficulty: z.enum(['Basic', 'Easy', 'Medium', 'Hard']).default('Medium'),
  problemUrl: z.union([safeHttpUrl, z.literal(''), z.literal('#')]).default(''),
  platform: questionPlatformSchema.default('leetcode'),
  companyTags: z.array(z.string()).default([]),
  patternTags: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export const generatedSubTopicSchema = z.object({
  title: z.string().trim().min(1).max(200),
  questions: z.array(generatedQuestionSchema).default([]),
});

export const generatedTopicSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(1000).optional(),
  questions: z.array(generatedQuestionSchema).optional(),
  subtopics: z.array(generatedSubTopicSchema).default([]),
});

export const sheetActionDiffSchema = z.object({
  summary: z.string(),
  addedTopics: z.array(generatedTopicSchema).default([]),
  removedQuestionIds: z.array(z.string()).default([]),
  reorderedTopicIds: z.array(z.string()).default([]),
});

export const sheetAgentPlanSchema = z.object({
  body: z.object({
    prompt: z.string().trim().min(2, 'Prompt must be at least 2 characters').max(5000),
    targetCount: z.number().int().min(5).max(100).optional().default(20),
    topicFocus: z.string().optional(),
    difficulty: z.string().optional(),
  }),
});

export const sheetAgentApplySchema = z.object({
  body: z.object({
    diff: sheetActionDiffSchema,
    destination: z.enum(['workspace', 'sheet', 'replace']).default('workspace'),
    sheetTitle: z.string().max(200).optional(),
    sheetDescription: z.string().max(1000).optional(),
    isPublic: z.boolean().optional().default(false),
  }),
});

export const exportFormatEnum = z.enum(['json', 'csv', 'markdown', 'anki']);
export type ExportFormat = z.infer<typeof exportFormatEnum>;

export const exportRequestSchema = z.object({
  body: z.object({
    format: exportFormatEnum.default('json'),
    includeAttempts: z.boolean().optional().default(true),
    includeNotes: z.boolean().optional().default(true),
  }),
});

export const importPreviewSchema = z.object({
  body: z.object({
    topics: z.array(generatedTopicSchema).min(1),
    conflictStrategy: z.enum(['skip', 'merge', 'replace']).default('skip'),
  }),
});

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;
export type GeneratedSubTopic = z.infer<typeof generatedSubTopicSchema>;
export type GeneratedTopic = z.infer<typeof generatedTopicSchema>;
export type SheetActionDiff = z.infer<typeof sheetActionDiffSchema>;
export type SheetAgentPlanInput = z.input<typeof sheetAgentPlanSchema>['body'];
export type SheetAgentApplyInput = z.input<typeof sheetAgentApplySchema>['body'];
export type ExportRequestInput = z.input<typeof exportRequestSchema>['body'];
export type ImportPreviewInput = z.input<typeof importPreviewSchema>['body'];

// SSE Event Stream Types
export type EventStreamType =
  | 'sync:progress'
  | 'sync:complete'
  | 'clone:complete'
  | 'export:ready'
  | 'notification:new'
  | 'job:update';

export interface SyncProgressEvent {
  type: 'sync:progress';
  jobId: string;
  platform?: string;
  completed?: number;
  total?: number;
  percent: number;
  message?: string;
}

export interface SyncCompleteEvent {
  type: 'sync:complete';
  jobId: string;
  percent: 100;
  successCount: number;
  failedPlatforms?: Array<{ platform: string; error: string }>;
}

export interface CloneCompleteEvent {
  type: 'clone:complete';
  jobId: string;
  sheetId: string;
  title: string;
  topicsCreated: number;
  questionsCreated: number;
}

export interface ExportReadyEvent {
  type: 'export:ready';
  jobId: string;
  exportId: string;
  format: ExportFormat;
  fileName: string;
  downloadUrl: string;
}

export interface NotificationNewEvent {
  type: 'notification:new';
  notification: {
    id: string;
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error' | string;
    link?: string | null;
    createdAt: string;
  };
}

export interface JobUpdateEvent {
  type: 'job:update';
  jobId: string;
  queue: string;
  jobType: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'FAILED' | string;
  progress: number;
  error?: string | null;
}

export type EventStreamPayload =
  | SyncProgressEvent
  | SyncCompleteEvent
  | CloneCompleteEvent
  | ExportReadyEvent
  | NotificationNewEvent
  | JobUpdateEvent;
