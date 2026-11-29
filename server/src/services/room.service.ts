import crypto from 'crypto';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { CreateRoomInput } from '@algoforge/shared';
import { groupRepository } from '../repositories/group.repository.js';
import { publishRoomEvent } from '../ws/rooms.js';
import { activeQuestionOwnerWhere } from './stats.service.js';

const buildRoomView = async (room: any) => {
  const qIds = Array.isArray(room.questionIds) ? (room.questionIds as string[]) : [];
  const questions =
    qIds.length > 0
      ? await prisma.question.findMany({
          where: { id: { in: qIds } },
          select: {
            id: true,
            title: true,
            difficulty: true,
            platform: true,
            problemUrl: true,
          },
        })
      : [];

  const qMap = new Map(questions.map((q) => [q.id, q]));
  const orderedQuestions = qIds.map((id) => qMap.get(id)).filter(Boolean);

  return {
    ...room,
    questions: orderedQuestions,
  };
};

export const createRoom = async (userId: string, data: CreateRoomInput) => {
  if (data.groupId) {
    const isMember = await groupRepository.isMember(data.groupId, userId);
    if (!isMember) {
      throw new AppError('Not a member of the selected group', 403);
    }
  }

  const uniqueQuestionIds = [...new Set(data.questionIds)];
  const validQuestions = await prisma.question.findMany({
    where: {
      ...activeQuestionOwnerWhere(userId),
      id: { in: uniqueQuestionIds },
    },
    select: { id: true },
  });

  if (validQuestions.length === 0) {
    throw new AppError('At least one valid question from your workspace is required', 400);
  }

  const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const room = await prisma.$transaction(async (tx) => {
    const created = await tx.studyRoom.create({
      data: {
        title: data.title,
        groupId: data.groupId ?? null,
        hostId: userId,
        inviteCode,
        durationMinutes: data.durationMinutes ?? 60,
        status: 'LOBBY',
        questionIds: validQuestions.map((q) => q.id),
      },
    });

    await tx.studyRoomParticipant.create({
      data: {
        roomId: created.id,
        userId,
        solvedIds: [],
        score: 0,
      },
    });

    return tx.studyRoom.findUnique({
      where: { id: created.id },
      include: {
        participants: {
          include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
        },
      },
    });
  });

  return buildRoomView(room);
};

export const joinRoom = async (userId: string, rawCode: string) => {
  const inviteCode = rawCode.trim().toUpperCase();
  const room = await prisma.studyRoom.findUnique({
    where: { inviteCode },
  });

  if (!room) {
    throw new AppError('Study room not found', 404);
  }

  if (room.status === 'COMPLETED') {
    throw new AppError('Study room has already ended', 400);
  }

  await prisma.studyRoomParticipant.upsert({
    where: {
      roomId_userId: { roomId: room.id, userId },
    },
    update: {},
    create: {
      roomId: room.id,
      userId,
      solvedIds: [],
      score: 0,
    },
  });

  const updated = await prisma.studyRoom.findUnique({
    where: { id: room.id },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
      },
    },
  });

  const view = await buildRoomView(updated);
  await publishRoomEvent(room.id, {
    type: 'room:state',
    roomId: room.id,
    payload: {
      status: view.status,
      startsAt: view.startsAt,
      endsAt: view.endsAt,
      participants: view.participants,
    },
  }).catch(() => {});

  return view;
};

export const getRoom = async (userId: string, roomId: string) => {
  const room = await prisma.studyRoom.findUnique({
    where: { id: roomId },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
        orderBy: { score: 'desc' },
      },
    },
  });

  if (!room) {
    throw new AppError('Study room not found', 404);
  }

  const isParticipant = room.hostId === userId || room.participants.some((p) => p.userId === userId);
  if (!isParticipant) {
    throw new AppError('Not authorized to view this study room', 403);
  }

  // Auto-transition expired active room to COMPLETED
  if (room.status === 'ACTIVE' && room.endsAt && room.endsAt.getTime() <= Date.now()) {
    const completed = await prisma.studyRoom.update({
      where: { id: room.id },
      data: { status: 'COMPLETED' },
      include: {
        participants: {
          include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
          orderBy: { score: 'desc' },
        },
      },
    });
    await publishRoomEvent(room.id, {
      type: 'room:end',
      roomId: room.id,
      payload: { status: 'COMPLETED', participants: completed.participants },
    }).catch(() => {});
    return buildRoomView(completed);
  }

  return buildRoomView(room);
};

export const startRoom = async (userId: string, roomId: string) => {
  const room = await prisma.studyRoom.findUnique({ where: { id: roomId } });
  if (!room) {
    throw new AppError('Study room not found', 404);
  }
  if (room.hostId !== userId) {
    throw new AppError('Only the room host can start the sprint', 403);
  }
  if (room.status !== 'LOBBY') {
    throw new AppError('Study room has already started or ended', 400);
  }

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + room.durationMinutes * 60_000);

  const updated = await prisma.studyRoom.update({
    where: { id: roomId },
    data: {
      status: 'ACTIVE',
      startsAt,
      endsAt,
    },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
      },
    },
  });

  const view = await buildRoomView(updated);
  await publishRoomEvent(roomId, {
    type: 'room:state',
    roomId,
    payload: {
      status: view.status,
      startsAt: view.startsAt,
      endsAt: view.endsAt,
      participants: view.participants,
    },
  }).catch(() => {});

  return view;
};

export const solveInRoom = async (userId: string, roomId: string, questionId: string) => {
  const room = await prisma.studyRoom.findUnique({ where: { id: roomId } });
  if (!room) {
    throw new AppError('Study room not found', 404);
  }
  if (room.status !== 'ACTIVE') {
    throw new AppError('Study room is not active', 400);
  }
  if (room.endsAt && room.endsAt.getTime() <= Date.now()) {
    await prisma.studyRoom.update({ where: { id: roomId }, data: { status: 'COMPLETED' } });
    throw new AppError('Study room timer has expired', 400);
  }

  const roomQuestionIds = Array.isArray(room.questionIds) ? (room.questionIds as string[]) : [];
  if (!roomQuestionIds.includes(questionId)) {
    throw new AppError('Question does not belong to this study room', 400);
  }

  const participant = await prisma.studyRoomParticipant.findUnique({
    where: { roomId_userId: { roomId, userId } },
  });
  if (!participant) {
    throw new AppError('You are not a participant in this room', 403);
  }

  const existingSolved = Array.isArray(participant.solvedIds) ? (participant.solvedIds as string[]) : [];
  if (existingSolved.includes(questionId)) {
    return getRoom(userId, roomId);
  }

  const minutesRemaining = room.endsAt
    ? Math.max(0, Math.floor((room.endsAt.getTime() - Date.now()) / 60_000))
    : 0;
  const points = 100 + minutesRemaining;

  const updatedParticipant = await prisma.studyRoomParticipant.update({
    where: { roomId_userId: { roomId, userId } },
    data: {
      solvedIds: [...existingSolved, questionId],
      score: { increment: points },
    },
    include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
  });

  await publishRoomEvent(roomId, {
    type: 'room:solve',
    roomId,
    payload: {
      userId,
      user: updatedParticipant.user,
      questionId,
      score: updatedParticipant.score,
      solvedCount: existingSolved.length + 1,
    },
  }).catch(() => {});

  return getRoom(userId, roomId);
};
