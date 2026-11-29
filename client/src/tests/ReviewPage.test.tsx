import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import userEvent from '@testing-library/user-event';
import ReviewPage from '../pages/ReviewPage';
import { reviewApi } from '../api/review';
import { questionsApi } from '../api/questions';

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('ReviewPage queue progression', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rates every card sequentially without skipping every second card when queue updates', async () => {
    let liveQueue = [
      { id: 'q1', title: 'Card One', difficulty: 'Easy', platform: 'leetcode', notes: 'Note 1' },
      { id: 'q2', title: 'Card Two', difficulty: 'Medium', platform: 'leetcode', notes: 'Note 2' },
      { id: 'q3', title: 'Card Three', difficulty: 'Hard', platform: 'codeforces', notes: 'Note 3' },
    ];

    vi.spyOn(reviewApi, 'getQueue').mockImplementation(async () => [...liveQueue]);
    vi.spyOn(reviewApi, 'getStats').mockResolvedValue({
      dueCount: 3,
      dueToday: 3,
      retentionRate: 90,
      lapsesCount: 0,
      upcoming7d: 5,
    });
    vi.spyOn(reviewApi, 'getForecast').mockResolvedValue([]);

    const attemptSpy = vi
      .spyOn(questionsApi, 'addAttempt')
      .mockImplementation(async (questionId: string) => {
        liveQueue = liveQueue.filter((q) => q.id !== questionId);
        return { id: questionId, title: '', isSolved: true };
      });

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    const user = userEvent.setup();
    render(
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <ReviewPage />
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>
    );

    // Card 1 appears
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Card One' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /reveal notes/i }));
    await user.click(screen.getByRole('button', { name: /3\s*good/i }));

    // Card 2 MUST appear next (NOT skipped to Card 3!)
    await waitFor(() => {
      expect(attemptSpy).toHaveBeenCalledWith('q1', expect.objectContaining({ confidence: 3 }));
      expect(screen.getByRole('heading', { name: 'Card Two' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /reveal notes/i }));
    await user.click(screen.getByRole('button', { name: /4\s*easy/i }));

    // Card 3 appears next
    await waitFor(() => {
      expect(attemptSpy).toHaveBeenCalledWith('q2', expect.objectContaining({ confidence: 4 }));
      expect(screen.getByRole('heading', { name: 'Card Three' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /reveal notes/i }));
    await user.click(screen.getByRole('button', { name: /5\s*trivial/i }));

    await waitFor(() => {
      expect(attemptSpy).toHaveBeenCalledWith('q3', expect.objectContaining({ confidence: 5 }));
      expect(screen.getByRole('heading', { name: 'All Caught Up' })).toBeInTheDocument();
    });
  });
});
