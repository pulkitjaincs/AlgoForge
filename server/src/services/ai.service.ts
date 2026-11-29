import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { cache } from '../utils/cache.js';
import { AppError } from '../utils/AppError.js';
import { getWeakAreas, getTopicMastery } from './analytics.service.js';
import { getReviewStats } from './review.service.js';
import { getUpcomingContests } from './contest.service.js';
import { getDailyPlan } from './practice.service.js';
import { getQuestionById } from './question.service.js';
import { AICoachPlan, SocraticHintResponse, GenerateStudyPathInput } from '@algoforge/shared';

// Guardrail regex to detect leaked code blocks or full implementations
const CODE_LEAK_REGEX =
  /(```[\s\S]*```|class\s+Solution|def\s+[a-zA-Z0-9_]+\s*\(|function\s+[a-zA-Z0-9_]+\s*\(|const\s+[a-zA-Z0-9_]+\s*=\s*\([^)]*\)\s*=>|public\s+(?:class|void|int|boolean|static)|int\s+main\s*\(|#include\s*<)/i;

const aiCoachPlanResponseSchema = z.object({
  headline: z.string().min(1),
  analysis: z.string().min(1),
  targetMinutes: z.number().int().min(15).max(360),
  contestAlert: z
    .object({
      platform: z.string(),
      title: z.string(),
      startTime: z.string(),
      hoursUntil: z.number(),
    })
    .optional(),
  recommendations: z
    .array(
      z.object({
        type: z.enum(['review', 'weak_area', 'contest_prep', 'speed_drill']),
        title: z.string(),
        reason: z.string(),
        difficulty: z.string().optional(),
        questionId: z.string().optional(),
      })
    )
    .min(1),
  motivationalTip: z.string().min(1),
});

const socraticHintResponseSchema = z.object({
  hintLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  levelName: z.enum(['conceptual', 'complexity_edge_case', 'counter_example']),
  guidance: z.string().min(1),
  complexityTarget: z.string().optional(),
  counterExample: z.string().optional(),
  thoughtPrompt: z.string().min(1),
});

const studyPathMilestoneSchema = z.object({
  week: z.number().int().min(1),
  title: z.string().min(1),
  focusPatterns: z.array(z.string()).default([]),
  targetCount: z.number().int().min(1).default(10),
  completedCount: z.number().int().min(0).default(0),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED']).default('PENDING'),
  notes: z.string().optional(),
});

const studyPathPlanResponseSchema = z.object({
  title: z.string().min(1),
  milestones: z.array(studyPathMilestoneSchema).min(1),
});

const callGeminiJson = async (prompt: string, temperature = 0.3): Promise<unknown> => {
  if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL) {
    throw new Error('Gemini not configured');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature,
          },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      throw new Error(`Gemini API responded with status ${res.status}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Empty response from Gemini');
    }

    return JSON.parse(rawText);
  } finally {
    clearTimeout(timeoutId);
  }
};

const sanitizeHintFields = (hint: SocraticHintResponse): SocraticHintResponse => {
  const safe = { ...hint };
  if (CODE_LEAK_REGEX.test(safe.guidance)) {
    safe.guidance =
      'Focus on the state invariant and what minimal information you need to preserve as you scan the input.';
  }
  if (CODE_LEAK_REGEX.test(safe.thoughtPrompt)) {
    safe.thoughtPrompt = 'Which subproblem or invariant determines whether your current step is optimal?';
  }
  if (safe.counterExample && CODE_LEAK_REGEX.test(safe.counterExample)) {
    safe.counterExample = '[2, 1, 2] with duplicate boundary values';
  }
  if (safe.complexityTarget && CODE_LEAK_REGEX.test(safe.complexityTarget)) {
    safe.complexityTarget = 'O(N log N) or O(N) Time';
  }
  return safe;
};

export const getUserStudyContext = async (userId: string) => {
  const [weakAreas, mastery, reviewStats, contests, dailyPlan] = await Promise.all([
    getWeakAreas(userId),
    getTopicMastery(userId),
    getReviewStats(userId),
    getUpcomingContests().catch(() => []),
    getDailyPlan(userId),
  ]);

  const now = new Date();
  const next48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const urgentContest = contests.find((c) => {
    const start = new Date(c.startTime);
    return start >= now && start <= next48Hours;
  });

  return {
    weakAreas,
    mastery,
    reviewStats,
    urgentContest,
    dailyPlan,
  };
};

export const getAICoachPlan = async (userId: string, forceRefresh = false): Promise<AICoachPlan> => {
  const cacheKey = `ai_coach_plan:${userId}`;
  const cooldownKey = `ai_coach_cooldown:${userId}`;

  if (forceRefresh) {
    const inCooldown = await cache.get<boolean>(cooldownKey);
    if (inCooldown) {
      throw new AppError('AI Coach plan can only be manually refreshed once per hour.', 429);
    }
  } else {
    const cached = await cache.get<AICoachPlan>(cacheKey);
    if (cached) return cached;
  }

  const context = await getUserStudyContext(userId);

  let plan: AICoachPlan;
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
    try {
      plan = await generateLLMCoachPlan(context);
    } catch {
      plan = generateHeuristicCoachPlan(context);
    }
  } else {
    plan = generateHeuristicCoachPlan(context);
  }

  // Isolate AI Coach cache tag from analytics/question toggles
  await cache.setWithTag(cacheKey, `user:${userId}:ai`, plan, 86400);

  if (forceRefresh) {
    await cache.set(cooldownKey, true, 3600);
  }

  return plan;
};

const generateLLMCoachPlan = async (
  context: Awaited<ReturnType<typeof getUserStudyContext>>
): Promise<AICoachPlan> => {
  const systemPrompt = `You are the AlgoForge AI Study Coach. Analyze real DSA telemetry and build a hyper-targeted daily prep plan.
Return ONLY valid JSON matching this exact schema:
{
  "headline": string,
  "analysis": string,
  "targetMinutes": number (between 45 and 120),
  "contestAlert": optional { "platform": string, "title": string, "startTime": string, "hoursUntil": number },
  "recommendations": array of { "type": "review" | "weak_area" | "contest_prep" | "speed_drill", "title": string, "reason": string, "difficulty": string },
  "motivationalTip": string
}`;

  const userPrompt = `Telemetry Context:
- Weak Topics (<50% mastery): ${JSON.stringify(context.weakAreas.map((w) => `${w.title} (${w.percentage}%)`))}
- Spaced Repetition Due Today: ${context.reviewStats.dueToday} questions (${context.reviewStats.overdue} overdue)
- Daily Queue Size: ${context.dailyPlan.review.length + context.dailyPlan.weak.length + context.dailyPlan.random.length}
- Upcoming Contest within 48h: ${context.urgentContest ? `${context.urgentContest.platform}: ${context.urgentContest.title} at ${context.urgentContest.startTime}` : 'None'}
`;

  const raw = await callGeminiJson(`${systemPrompt}\n\n${userPrompt}`, 0.3);
  return aiCoachPlanResponseSchema.parse(raw);
};

const generateHeuristicCoachPlan = (
  context: Awaited<ReturnType<typeof getUserStudyContext>>
): AICoachPlan => {
  const { weakAreas, reviewStats, urgentContest, dailyPlan } = context;

  const recommendations: AICoachPlan['recommendations'] = [];
  let headline = 'Steady Progress: Daily Spaced Repetition';
  let analysis = 'Maintaining consistent daily practice keeps solved problem patterns fresh in memory.';
  let targetMinutes = 60;

  let contestAlert: AICoachPlan['contestAlert'] = undefined;
  if (urgentContest) {
    const hoursUntil = Math.max(
      1,
      Math.round((new Date(urgentContest.startTime).getTime() - Date.now()) / (1000 * 3600))
    );
    contestAlert = {
      platform: urgentContest.platform,
      title: urgentContest.title,
      startTime: urgentContest.startTime,
      hoursUntil,
    };
    headline = `Contest in ${hoursUntil}h: Priority Drills on ${urgentContest.platform.toUpperCase()}`;
    analysis = `You have an upcoming ${urgentContest.platform} contest. Prioritize quick reviews and warm-up problems over heavy new topics.`;
    targetMinutes = 45;
    recommendations.push({
      type: 'contest_prep',
      title: 'Warm-up implementation drill',
      reason: 'Calibrate speed on string manipulation or two-pointer logic before contest starts',
      difficulty: 'Easy',
    });
  }

  if (reviewStats.dueToday > 0) {
    recommendations.push({
      type: 'review',
      title: `Clear ${Math.min(reviewStats.dueToday, 4)} due review items`,
      reason: 'Spaced repetition preserves problem-solving intuition and prevents retention decay',
      difficulty: 'Medium',
      questionId: dailyPlan.review[0]?.id as string | undefined,
    });
  }

  if (weakAreas.length > 0) {
    const topWeak = weakAreas[0];
    if (!urgentContest) {
      headline = `Strengthen Weak Anchor: ${topWeak.title} (${topWeak.percentage}% mastery)`;
      analysis = `${topWeak.title} is currently your lowest mastery area. Tackling 2 focused problems today will balance your topic distribution.`;
    }
    recommendations.push({
      type: 'weak_area',
      title: `${topWeak.title} Pattern Drill`,
      reason: `Mastery is at ${topWeak.percentage}%. Target core patterns and sub-cases`,
      difficulty: 'Medium',
      questionId: dailyPlan.weak[0]?.id,
    });
  }

  if (dailyPlan.random.length > 0) {
    recommendations.push({
      type: 'speed_drill',
      title: dailyPlan.random[0].title || 'Unseen Problem Challenge',
      reason: 'Simulates real interview conditions with unprimed problem statement',
      difficulty: dailyPlan.random[0].difficulty || 'Medium',
      questionId: dailyPlan.random[0].id,
    });
  }

  return {
    headline,
    analysis,
    targetMinutes,
    contestAlert,
    recommendations: recommendations.slice(0, 4),
    motivationalTip: 'Consistency beats intensity. 60 focused minutes beats 4 hours of passive reading.',
  };
};

export const getSocraticHint = async (
  userId: string,
  questionId: string,
  hintLevel: 1 | 2 | 3,
  userCode?: string,
  currentApproach?: string,
  language?: string,
  sessionId?: string
): Promise<SocraticHintResponse> => {
  const question = await getQuestionById(userId, questionId);

  const levelNames: Record<1 | 2 | 3, SocraticHintResponse['levelName']> = {
    1: 'conceptual',
    2: 'complexity_edge_case',
    3: 'counter_example',
  };
  const levelName = levelNames[hintLevel];

  let existingSession: { id: string; messages: unknown; maxLevelReached: number } | null = null;
  if (sessionId && typeof prisma.hintSession?.findFirst === 'function') {
    existingSession = await prisma.hintSession
      .findFirst({
        where: { id: sessionId, userId, questionId },
        select: { id: true, messages: true, maxLevelReached: true },
      })
      .catch(() => null);
  }

  const priorMessages = Array.isArray(existingSession?.messages) ? existingSession.messages : [];

  let hint: SocraticHintResponse;
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
    try {
      const llmHint = await generateLLMSocraticHint(
        question,
        hintLevel,
        levelName,
        userCode,
        currentApproach,
        language,
        priorMessages
      );
      hint = sanitizeHintFields(llmHint);
    } catch {
      hint = generateHeuristicHint(question, hintLevel, levelName);
    }
  } else {
    hint = generateHeuristicHint(question, hintLevel, levelName);
  }

  const nextMessages = [
    ...priorMessages,
    {
      role: 'user',
      hintLevel,
      language: language || null,
      approach: currentApproach || null,
      hasCode: Boolean(userCode),
      createdAt: new Date().toISOString(),
    },
    {
      role: 'assistant',
      ...hint,
      createdAt: new Date().toISOString(),
    },
  ].slice(-20);

  let resolvedSessionId = existingSession?.id;
  if (typeof prisma.hintSession?.create === 'function') {
    try {
      if (existingSession) {
        const updated = await prisma.hintSession.update({
          where: { id: existingSession.id },
          data: {
            messages: nextMessages as any,
            maxLevelReached: Math.max(existingSession.maxLevelReached, hintLevel),
          },
          select: { id: true },
        });
        resolvedSessionId = updated.id;
      } else {
        const created = await prisma.hintSession.create({
          data: {
            userId,
            questionId,
            messages: nextMessages as any,
            maxLevelReached: hintLevel,
          },
          select: { id: true },
        });
        resolvedSessionId = created.id;
      }
    } catch {
      // Non-fatal in case HintSession write is mocked/unavailable
    }
  }

  return {
    ...hint,
    ...(resolvedSessionId ? { sessionId: resolvedSessionId } : {}),
  };
};

const generateLLMSocraticHint = async (
  question: any,
  hintLevel: 1 | 2 | 3,
  levelName: SocraticHintResponse['levelName'],
  userCode?: string,
  currentApproach?: string,
  language?: string,
  priorMessages: unknown[] = []
): Promise<SocraticHintResponse> => {
  const systemPrompt = `You are the AlgoForge Socratic DSA Tutor.
CRITICAL RULE: NEVER provide runnable code, code blocks, pseudocode, or complete implementations.
- Level 1 (conceptual): High-level intuition, analogy, and algorithmic category.
- Level 2 (complexity_edge_case): Optimal Big-O target and subtle edge cases.
- Level 3 (counter_example): Minimal breaking test input and question exposing brute-force flaws.

Return ONLY valid JSON:
{
  "hintLevel": ${hintLevel},
  "levelName": "${levelName}",
  "guidance": string,
  "complexityTarget": optional string,
  "counterExample": optional string,
  "thoughtPrompt": string
}`;

  const promptContent = `Problem: ${question.title} (${question.difficulty || 'Medium'})
Platform: ${question.platform || 'LeetCode'}
Language: ${language || 'Not specified'}
User's Code Attempt: ${userCode ? userCode.slice(0, 1500) : 'None provided'}
User's Stated Approach: ${currentApproach || 'None stated'}
Prior Hint Turns: ${priorMessages.length > 0 ? JSON.stringify(priorMessages.slice(-4)) : 'None'}
Requested Hint Level: ${hintLevel} (${levelName})`;

  const raw = await callGeminiJson(`${systemPrompt}\n\n${promptContent}`, 0.3);
  return socraticHintResponseSchema.parse(raw);
};

const generateHeuristicHint = (
  question: any,
  hintLevel: 1 | 2 | 3,
  levelName: SocraticHintResponse['levelName']
): SocraticHintResponse => {
  if (hintLevel === 1) {
    return {
      hintLevel: 1,
      levelName: 'conceptual',
      guidance: `Break down "${question.title}". Consider whether optimal substructure allows solving smaller subproblems first, or if sorting/indexing unlocks a two-pointer invariant.`,
      thoughtPrompt: 'What invariant remains true as you iterate from left to right?',
    };
  }

  if (hintLevel === 2) {
    return {
      hintLevel: 2,
      levelName: 'complexity_edge_case',
      guidance:
        'Watch out for boundary conditions: empty input arrays, negative integers, duplicate values, and potential 32-bit integer overflows.',
      complexityTarget: question.difficulty === 'Easy' ? 'O(N) Time, O(1) Space' : 'O(N log N) or O(N) Time',
      thoughtPrompt: 'Does your solution perform redundant lookups that a Hash Map or Precomputation could eliminate?',
    };
  }

  return {
    hintLevel: 3,
    levelName: 'counter_example',
    guidance: 'Test your logic against an edge case where greedy choices produce a suboptimal outcome.',
    counterExample: '[3, 1, 2, 4] with single-element partitions',
    thoughtPrompt:
      'If all elements are identical, does your termination condition cleanly halt without an off-by-one error?',
  };
};

export const generateStudyPath = async (userId: string, input: GenerateStudyPathInput) => {
  const [weakAreas, mastery] = await Promise.all([getWeakAreas(userId), getTopicMastery(userId)]);

  const targetDate = input.targetDate ? new Date(input.targetDate) : null;
  const totalWeeks = targetDate
    ? Math.min(16, Math.max(2, Math.ceil((targetDate.getTime() - Date.now()) / (7 * 86400000))))
    : 6;
  const problemsPerWeek = Math.max(4, Math.round(input.weeklyHours * 1.5));

  let title = input.title?.trim() || `${input.targetRole} Prep Roadmap (${totalWeeks}w)`;
  let milestones: Array<z.infer<typeof studyPathMilestoneSchema>> = [];

  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
    try {
      const prompt = `Create a ${totalWeeks}-week DSA study roadmap for target role "${input.targetRole}" at ${input.weeklyHours} hrs/week.
Weak areas: ${JSON.stringify(weakAreas)}.
Topic mastery: ${JSON.stringify(mastery.slice(0, 10))}.
Return JSON: { "title": string, "milestones": [{ "week": number, "title": string, "focusPatterns": string[], "targetCount": number, "completedCount": 0, "status": "PENDING" | "IN_PROGRESS", "notes": string }] }`;
      const raw = await callGeminiJson(prompt, 0.3);
      const parsed = studyPathPlanResponseSchema.parse(raw);
      title = parsed.title;
      milestones = parsed.milestones;
    } catch {
      milestones = [];
    }
  }

  if (milestones.length === 0) {
    const coreTracks = [
      ...weakAreas.map((w) => w.title),
      'Arrays & Two Pointers',
      'Sliding Window & Binary Search',
      'Trees & Graphs',
      'Dynamic Programming',
      'Heaps, Tries & Greedy',
      'Mock Sprints & Mixed Review',
    ];
    const uniqueTracks = [...new Set(coreTracks)];
    milestones = Array.from({ length: totalWeeks }, (_, idx) => {
      const track = uniqueTracks[idx % uniqueTracks.length];
      return {
        week: idx + 1,
        title: `Week ${idx + 1}: ${track}`,
        focusPatterns: [track],
        targetCount: problemsPerWeek,
        completedCount: 0,
        status: idx === 0 ? 'IN_PROGRESS' : 'PENDING',
        notes: idx === 0 ? 'Start with foundational problems and log SM-2 confidence ratings.' : undefined,
      };
    });
  }

  return prisma.$transaction(async (tx) => {
    await tx.studyPath.updateMany({
      where: { userId, status: 'ACTIVE' },
      data: { status: 'ARCHIVED' },
    });

    await tx.user.update({
      where: { id: userId },
      data: {
        targetRole: input.targetRole,
        ...(targetDate ? { targetDate } : {}),
      },
    });

    return tx.studyPath.create({
      data: {
        userId,
        title,
        targetRole: input.targetRole,
        targetDate,
        weeklyHours: Math.round(input.weeklyHours),
        milestones: milestones as any,
        status: 'ACTIVE',
      },
    });
  });
};

export const getActiveStudyPath = async (userId: string) => {
  return prisma.studyPath.findFirst({
    where: { userId, status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
  });
};

export const rebalanceStudyPath = async (userId: string, pathId: string) => {
  const path = await prisma.studyPath.findFirst({
    where: { id: pathId, userId },
  });
  if (!path) {
    throw new AppError('Study path not found', 404);
  }

  const weakAreas = await getWeakAreas(userId);
  const existingMilestones = Array.isArray(path.milestones)
    ? (path.milestones as Array<z.infer<typeof studyPathMilestoneSchema>>)
    : [];

  const remainingWeeks = path.targetDate
    ? Math.min(16, Math.max(1, Math.ceil((path.targetDate.getTime() - Date.now()) / (7 * 86400000))))
    : Math.max(1, existingMilestones.filter((m) => m.status !== 'COMPLETED').length || 4);

  const completed = existingMilestones.filter((m) => m.status === 'COMPLETED');
  const pending = existingMilestones.filter((m) => m.status !== 'COMPLETED');
  const totalRemainingTarget = pending.reduce((sum, m) => sum + Math.max(0, m.targetCount - m.completedCount), 0);
  const perWeekTarget = Math.max(4, Math.ceil(totalRemainingTarget / remainingWeeks));

  const rebalancedPending = pending.map((m, idx) => ({
    ...m,
    week: completed.length + idx + 1,
    targetCount: idx === 0 && weakAreas[0] ? Math.max(perWeekTarget, m.targetCount) : perWeekTarget,
    status: idx === 0 ? ('IN_PROGRESS' as const) : ('PENDING' as const),
    notes:
      idx === 0 && weakAreas[0]
        ? `Rebalanced focus: reinforce ${weakAreas[0].title} (${weakAreas[0].percentage}% mastery).`
        : m.notes,
  }));

  const updatedMilestones = [...completed, ...rebalancedPending];

  return prisma.studyPath.update({
    where: { id: path.id },
    data: {
      milestones: updatedMilestones as any,
    },
  });
};
