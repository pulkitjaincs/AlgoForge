import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { cache } from '../utils/cache.js';
import { AppError } from '../utils/AppError.js';
import { sheetRepository } from '../repositories/sheet.repository.js';
import { topicRepository } from '../repositories/topic.repository.js';
import {
  SheetAgentPlanInput,
  SheetActionDiff,
  SheetAgentApplyInput,
  GeneratedTopic,
  sheetActionDiffSchema,
} from '@algoforge/shared';
import { logger } from '../utils/logger.js';

export const planSheetAction = async (
  userId: string,
  input: SheetAgentPlanInput
): Promise<SheetActionDiff> => {
  const { prompt, targetCount = 20, topicFocus, difficulty } = input;

  const currentTopics = await prisma.topic.findMany({
    where: { userId, deletedAt: null },
    include: {
      subTopics: {
        where: { deletedAt: null },
        include: {
          questions: {
            where: { deletedAt: null },
            select: { id: true, title: true, difficulty: true, isSolved: true },
          },
        },
      },
      questions: {
        where: { deletedAt: null, subTopicId: null },
        select: { id: true, title: true, difficulty: true, isSolved: true },
      },
    },
  });

  const topicSummaries = currentTopics.map((t) => {
    const allQs = [...t.questions, ...t.subTopics.flatMap((st) => st.questions)];
    return {
      id: t.id,
      title: t.title,
      totalQuestions: allQs.length,
      solvedCount: allQs.filter((q) => q.isSolved).length,
      questions: allQs.map((q) => ({ id: q.id, title: q.title, difficulty: q.difficulty, isSolved: q.isSolved })),
    };
  });

  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
    try {
      return await generateLLMActionPlan({
        prompt,
        targetCount,
        topicFocus,
        difficulty,
        currentTopics: topicSummaries,
      });
    } catch (err) {
      logger.warn({ err }, 'Gemini Agent call failed, falling back to heuristic curriculum engine');
    }
  }

  return generateHeuristicActionPlan({
    prompt,
    targetCount,
    topicFocus,
    difficulty,
    currentTopics: topicSummaries,
  });
};

const generateLLMActionPlan = async (context: {
  prompt: string;
  targetCount: number;
  topicFocus?: string;
  difficulty?: string;
  currentTopics: Array<{
    id: string;
    title: string;
    totalQuestions: number;
    solvedCount: number;
    questions: Array<{ id: string; title: string; difficulty: string; isSolved: boolean }>;
  }>;
}): Promise<SheetActionDiff> => {
  const systemPrompt = `You are the AlgoForge AI Sheet Copilot. You are an expert DSA curriculum engineer and FAANG interview prep mentor.
Analyze the user's natural language command and their current sheet topics.
Generate a structured Action Diff conforming strictly to this JSON format:
{
  "summary": string,
  "addedTopics": array of {
    "title": string,
    "description": optional string,
    "questions": optional array of question objects,
    "subtopics": array of {
      "title": string,
      "questions": array of {
        "title": string,
        "difficulty": "Basic" | "Easy" | "Medium" | "Hard",
        "problemUrl": string,
        "platform": "leetcode" | "gfg" | "codeforces" | "atcoder" | "codechef" | "other",
        "companyTags": array of strings,
        "patternTags": optional array of strings
      }
    }
  },
  "removedQuestionIds": array of strings,
  "reorderedTopicIds": array of strings
}

RULES:
1. Always generate authentic canonical DSA problems with real URLs.
2. Total questions across addedTopics should be approximately ${context.targetCount} problems unless explicitly requested otherwise.
Return ONLY valid JSON.`;

  const userPayload = {
    instruction: context.prompt,
    desiredCount: context.targetCount,
    topicFocus: context.topicFocus || 'All Topics',
    difficultyPreference: context.difficulty || 'Any',
    existingTopicsSummary: context.currentTopics.map((t) => ({
      id: t.id,
      title: t.title,
      questionCount: t.totalQuestions,
      solvedCount: t.solvedCount,
      questions: t.questions,
    })),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${systemPrompt}\n\nUser Request & Context:\n${JSON.stringify(userPayload, null, 2)}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.3,
          },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      throw new Error(`Gemini Sheet Agent responded with status ${res.status}`);
    }

    const json: any = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Empty response from Gemini Sheet Agent');
    }

    const parsed = sheetActionDiffSchema.parse(JSON.parse(rawText));
    return parsed;
  } finally {
    clearTimeout(timeoutId);
  }
};

const generateHeuristicActionPlan = (context: {
  prompt: string;
  targetCount: number;
  topicFocus?: string;
  difficulty?: string;
  currentTopics: Array<{
    id: string;
    title: string;
    totalQuestions: number;
    solvedCount: number;
    questions: Array<{ id: string; title: string; difficulty: string; isSolved: boolean }>;
  }>;
}): SheetActionDiff => {
  const lowerPrompt = context.prompt.toLowerCase();

  const removedQuestionIds: string[] = [];
  if (lowerPrompt.includes('prune') || lowerPrompt.includes('remove solved') || lowerPrompt.includes('clean')) {
    for (const t of context.currentTopics) {
      for (const q of t.questions) {
        if (q.isSolved) {
          removedQuestionIds.push(q.id);
        }
      }
    }
  }

  const canonicalTopics: GeneratedTopic[] = [
    {
      title: 'Arrays & Two Pointers',
      description: 'Foundational array patterns, two pointers, and sliding window techniques.',
      subtopics: [
        {
          title: 'Two Pointers & Sliding Window',
          questions: [
            {
              title: 'Two Sum',
              difficulty: 'Easy',
              problemUrl: 'https://leetcode.com/problems/two-sum/',
              platform: 'leetcode',
              companyTags: ['Amazon', 'Google', 'Meta'],
              patternTags: ['Hash Map', 'Two Pointers'],
            },
            {
              title: '3Sum',
              difficulty: 'Medium',
              problemUrl: 'https://leetcode.com/problems/3sum/',
              platform: 'leetcode',
              companyTags: ['Amazon', 'Meta'],
              patternTags: ['Two Pointers', 'Sorting'],
            },
            {
              title: 'Container With Most Water',
              difficulty: 'Medium',
              problemUrl: 'https://leetcode.com/problems/container-with-most-water/',
              platform: 'leetcode',
              companyTags: ['Google', 'Amazon'],
              patternTags: ['Two Pointers', 'Greedy'],
            },
            {
              title: 'Trapping Rain Water',
              difficulty: 'Hard',
              problemUrl: 'https://leetcode.com/problems/trapping-rain-water/',
              platform: 'leetcode',
              companyTags: ['Amazon', 'Google', 'Goldman Sachs'],
              patternTags: ['Two Pointers', 'Monotonic Stack'],
            },
          ],
        },
      ],
    },
    {
      title: 'Trees & Graphs',
      description: 'Hierarchical traversals, shortest paths, and topological ordering.',
      subtopics: [
        {
          title: 'Binary Tree Traversals & Properties',
          questions: [
            {
              title: 'Maximum Depth of Binary Tree',
              difficulty: 'Easy',
              problemUrl: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/',
              platform: 'leetcode',
              companyTags: ['Amazon', 'Microsoft'],
              patternTags: ['DFS', 'Trees'],
            },
            {
              title: 'Lowest Common Ancestor of a Binary Tree',
              difficulty: 'Medium',
              problemUrl: 'https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/',
              platform: 'leetcode',
              companyTags: ['Meta', 'Amazon'],
              patternTags: ['DFS', 'Trees'],
            },
            {
              title: 'Binary Tree Maximum Path Sum',
              difficulty: 'Hard',
              problemUrl: 'https://leetcode.com/problems/binary-tree-maximum-path-sum/',
              platform: 'leetcode',
              companyTags: ['Google', 'Meta', 'Amazon'],
              patternTags: ['Tree DP', 'DFS'],
            },
            {
              title: 'Course Schedule II',
              difficulty: 'Medium',
              problemUrl: 'https://leetcode.com/problems/course-schedule-ii/',
              platform: 'leetcode',
              companyTags: ['Google', 'Uber', 'Amazon'],
              patternTags: ['Topological Sort', 'BFS'],
            },
          ],
        },
      ],
    },
    {
      title: 'Dynamic Programming',
      description: 'Optimal substructure, memoization, and bottom-up DP grids.',
      subtopics: [
        {
          title: 'Subsequences & Knapsack Patterns',
          questions: [
            {
              title: 'Climbing Stairs',
              difficulty: 'Easy',
              problemUrl: 'https://leetcode.com/problems/climbing-stairs/',
              platform: 'leetcode',
              companyTags: ['Amazon', 'Google'],
              patternTags: ['1D DP'],
            },
            {
              title: 'Coin Change',
              difficulty: 'Medium',
              problemUrl: 'https://leetcode.com/problems/coin-change/',
              platform: 'leetcode',
              companyTags: ['Amazon', 'Microsoft', 'Bloomberg'],
              patternTags: ['Unbounded Knapsack', 'DP'],
            },
            {
              title: 'Longest Increasing Subsequence',
              difficulty: 'Medium',
              problemUrl: 'https://leetcode.com/problems/longest-increasing-subsequence/',
              platform: 'leetcode',
              companyTags: ['Google', 'Meta'],
              patternTags: ['LIS', 'Binary Search'],
            },
            {
              title: 'Word Break',
              difficulty: 'Medium',
              problemUrl: 'https://leetcode.com/problems/word-break/',
              platform: 'leetcode',
              companyTags: ['Amazon', 'Meta'],
              patternTags: ['String DP', 'Trie'],
            },
          ],
        },
      ],
    },
  ];

  const totalCount = canonicalTopics.flatMap((t) => t.subtopics.flatMap((st) => st.questions)).length;

  return {
    summary: `Curated ${canonicalTopics.length} core DSA topics (${totalCount} problems) tailored to ${context.prompt}.${removedQuestionIds.length > 0 ? ` Marked ${removedQuestionIds.length} solved problems for pruning.` : ''}`,
    addedTopics: canonicalTopics,
    removedQuestionIds,
    reorderedTopicIds: [],
  };
};

export const applySheetAction = async (userId: string, input: SheetAgentApplyInput) => {
  const { diff, destination, sheetTitle, sheetDescription, isPublic } = input;

  // Case 1: Save as New Public/Community Sheet (enforce publishSheet guards)
  if (destination === 'sheet') {
    const addedTopics = diff.addedTopics || [];
    if (addedTopics.length === 0) {
      throw new AppError('Cannot publish an empty sheet', 400);
    }
    if (addedTopics.length > 100) {
      throw new AppError('Sheet exceeds maximum allowed topics (100)', 400);
    }

    let totalQuestions = 0;
    const normalizedTopics = addedTopics.map((t) => {
      const subList = t.subtopics || (t as any).subTopics || [];
      const topQuestions = t.questions || [];
      totalQuestions += topQuestions.length;
      for (const sub of subList) {
        totalQuestions += sub.questions?.length || 0;
      }
      return {
        title: t.title,
        description: t.description || '',
        questions: topQuestions,
        subtopics: subList,
        subTopics: subList,
      };
    });

    if (totalQuestions === 0) {
      throw new AppError('Cannot publish a sheet with zero questions', 400);
    }
    if (totalQuestions > 1000) {
      throw new AppError('Sheet exceeds maximum allowed questions (1000)', 400);
    }

    const serialized = JSON.stringify(normalizedTopics);
    if (Buffer.byteLength(serialized, 'utf8') > 2 * 1024 * 1024) {
      throw new AppError('Sheet data payload exceeds 2MB limit', 400);
    }

    const title = sheetTitle?.trim() || `Curated Sheet (${new Date().toLocaleDateString()})`;
    const description = sheetDescription || diff.summary || 'AI-curated DSA curriculum';

    const sheet = await sheetRepository.create({
      title,
      description,
      isPublic: isPublic ?? true,
      author: { connect: { id: userId } },
      topics: JSON.parse(serialized),
    });

    return {
      success: true,
      message: `Created community sheet "${sheet.title}"`,
      sheetId: sheet.id,
    };
  }

  // Case 2 & 3: Workspace Commit (Append or Replace) — completely atomic
  await prisma.$transaction(async (tx) => {
    if (destination === 'replace') {
      const deletedAt = new Date();
      await tx.topic.updateMany({
        where: { userId, deletedAt: null },
        data: { deletedAt },
      });
      await tx.subTopic.updateMany({
        where: { topic: { userId }, deletedAt: null },
        data: { deletedAt },
      });
      await tx.question.updateMany({
        where: {
          OR: [{ userId }, { topic: { userId } }, { subTopic: { topic: { userId } } }],
          deletedAt: null,
        },
        data: { deletedAt },
      });
    }

    if (diff.removedQuestionIds && diff.removedQuestionIds.length > 0) {
      await tx.question.updateMany({
        where: {
          id: { in: diff.removedQuestionIds },
          OR: [{ userId }, { topic: { userId } }, { subTopic: { topic: { userId } } }],
        },
        data: { deletedAt: new Date() },
      });
    }

    const currentCount = await tx.topic.count({ where: { userId, deletedAt: null } });
    let globalOrder = destination === 'replace' ? 0 : currentCount;

    for (const topicData of diff.addedTopics || []) {
      const topic = await tx.topic.create({
        data: {
          title: topicData.title,
          description: topicData.description || '',
          order: globalOrder++,
          status: 'Pending',
          userId,
        },
        select: { id: true },
      });

      const subtopicsList = topicData.subtopics || (topicData as any).subTopics || [];
      if (subtopicsList && subtopicsList.length > 0) {
        for (let sIdx = 0; sIdx < subtopicsList.length; sIdx++) {
          const sub = subtopicsList[sIdx];
          const subTopic = await tx.subTopic.create({
            data: {
              title: sub.title,
              order: sIdx,
              topicId: topic.id,
            },
            select: { id: true },
          });

          if (sub.questions && sub.questions.length > 0) {
            await tx.question.createMany({
              data: sub.questions.map((q: any, qIdx: number) => ({
                title: q.title,
                difficulty: q.difficulty || 'Medium',
                order: qIdx,
                problemUrl: q.problemUrl || '#',
                platform: q.platform || 'leetcode',
                resource: '#',
                companyTags: q.companyTags || [],
                patternTags: q.patternTags || [],
                notes: q.notes || '',
                userId,
                topicId: topic.id,
                subTopicId: subTopic.id,
              })),
            });
          }
        }
      }

      if (topicData.questions && topicData.questions.length > 0) {
        await tx.question.createMany({
          data: topicData.questions.map((q: any, qIdx: number) => ({
            title: q.title,
            difficulty: q.difficulty || 'Medium',
            order: qIdx,
            problemUrl: q.problemUrl || '#',
            platform: q.platform || 'leetcode',
            resource: '#',
            companyTags: q.companyTags || [],
            patternTags: q.patternTags || [],
            notes: q.notes || '',
            userId,
            topicId: topic.id,
            subTopicId: null,
          })),
        });
      }
    }

    if (diff.reorderedTopicIds && diff.reorderedTopicIds.length > 0) {
      await topicRepository.reorder(userId, diff.reorderedTopicIds, tx as any);
    }
  });

  await Promise.all([
    cache.invalidateTag(`user:${userId}:topics`),
    cache.invalidateTag(`user:${userId}:analytics`),
    cache.invalidateTag(`user:${userId}:review`),
  ]);

  return {
    success: true,
    message:
      destination === 'replace'
        ? 'Active workspace replaced with new curriculum'
        : 'Applied changes to active workspace',
  };
};
