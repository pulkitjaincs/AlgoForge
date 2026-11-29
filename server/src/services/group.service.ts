import crypto from 'crypto';
import {
  groupRepository,
  LeaderboardWindow,
  LeaderboardSource,
} from '../repositories/group.repository.js';
import { CreateGroupInput, JoinGroupInput, CreateChallengeInput } from '@algoforge/shared';
import { AppError } from '../utils/AppError.js';
import { prisma } from '../config/database.js';

export const createGroup = async (userId: string, data: CreateGroupInput) => {
  const inviteCode = crypto.randomBytes(4).toString('hex');
  return groupRepository.create(
    {
      name: data.name,
      inviteCode,
    },
    userId
  );
};

export const joinGroup = async (userId: string, data: JoinGroupInput) => {
  const group = await groupRepository.findByInviteCode(data.inviteCode);
  if (!group) {
    throw new AppError('Invalid invite code', 404);
  }

  const isMember = await groupRepository.isMember(group.id, userId);
  if (isMember) {
    throw new AppError('You are already a member of this group', 400);
  }

  await groupRepository.addMember(group.id, userId);
  if (typeof prisma.groupActivity?.create === 'function') {
    try {
      await prisma.groupActivity.create({
        data: {
          groupId: group.id,
          userId,
          type: 'member_joined',
          payload: { groupName: group.name },
        },
      });
    } catch {
      // Non-fatal
    }
  }
  return groupRepository.findById(group.id);
};

export const getGroup = async (userId: string, groupId: string) => {
  const isMember = await groupRepository.isMember(groupId, userId);
  if (!isMember) {
    throw new AppError('Not authorized to view this group', 403);
  }

  const group = await groupRepository.findById(groupId);
  if (!group) {
    throw new AppError('Group not found', 404);
  }
  return group;
};

export const getMyGroups = async (userId: string) => {
  return groupRepository.findByUserId(userId);
};

export const leaveGroup = async (userId: string, groupId: string) => {
  const isMember = await groupRepository.isMember(groupId, userId);
  if (!isMember) {
    throw new AppError('You are not a member of this group', 400);
  }

  await groupRepository.leaveGroupTransaction(groupId, userId);
};

export const getLeaderboard = async (
  userId: string,
  groupId: string,
  window: LeaderboardWindow = '7d',
  source: LeaderboardSource = 'combined'
) => {
  const isMember = await groupRepository.isMember(groupId, userId);
  if (!isMember) {
    throw new AppError('Not authorized to view this group', 403);
  }

  return groupRepository.getLeaderboard(groupId, window, source);
};

export const getFeed = async (userId: string, groupId: string) => {
  const isMember = await groupRepository.isMember(groupId, userId);
  if (!isMember) {
    throw new AppError('Not authorized to view this group', 403);
  }

  return groupRepository.getFeed(groupId);
};

export const createChallenge = async (userId: string, groupId: string, data: CreateChallengeInput) => {
  const isMember = await groupRepository.isMember(groupId, userId);
  if (!isMember) {
    throw new AppError('Not authorized to create a challenge in this group', 403);
  }

  const startsAt = data.startsAt ? new Date(data.startsAt) : new Date();
  const endsAt = new Date(data.endsAt);
  if (endsAt <= startsAt) {
    throw new AppError('Challenge end time must be after start time', 400);
  }

  return groupRepository.createChallenge({
    groupId,
    creatorId: userId,
    title: data.title,
    metric: data.metric || 'solved_count',
    targetValue: data.targetValue,
    startsAt,
    endsAt,
    sheetId: data.sheetId,
  });
};
