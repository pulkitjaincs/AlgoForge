import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import userEvent from '@testing-library/user-event';
import { useTopicStats } from '../hooks/useTopics';
import { topicsApi } from '../api/topics';
import { questionsApi } from '../api/questions';
import { QuestionItem } from '../components/features/sheet/QuestionItem';

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      HelmetProvider,
      null,
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        React.createElement(MemoryRouter, null, children)
      )
    );
}

function TopicStatsProbe() {
  const { data, isLoading } = useTopicStats();
  if (isLoading) return React.createElement('div', null, 'loading');
  return React.createElement(
    'div',
    null,
    `${data?.solved ?? 0}/${data?.total ?? 0} (${data?.progress ?? 0}%)`
  );
}

describe('useTopicStats & QuestionItem unsolve wiring', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('unwraps useTopicStats directly from topicsApi.getStats', async () => {
    vi.spyOn(topicsApi, 'getStats').mockResolvedValue({
      total: 50,
      solved: 25,
      progress: 50,
    });

    const Wrapper = createWrapper();
    render(React.createElement(Wrapper, null, React.createElement(TopicStatsProbe)));

    await waitFor(() => {
      expect(screen.getByText('25/50 (50%)')).toBeInTheDocument();
    });
  });

  it('calls PATCH toggleSolved (not PUT update) when unsolving a solved QuestionItem', async () => {
    const toggleSpy = vi.spyOn(questionsApi, 'toggleSolved').mockResolvedValue({
      id: 'q1',
      title: 'Two Sum',
      isSolved: false,
    });
    const updateSpy = vi.spyOn(questionsApi, 'update').mockResolvedValue({
      id: 'q1',
      title: 'Two Sum',
      isSolved: false,
    });

    const user = userEvent.setup();
    const Wrapper = createWrapper();

    render(
      React.createElement(
        Wrapper,
        null,
        React.createElement(QuestionItem, {
          question: {
            id: 'q1',
            title: 'Two Sum',
            isSolved: true,
            difficulty: 'Easy',
            platform: 'leetcode',
          },
          topicId: 't1',
          subTopicId: null,
          onEdit: vi.fn(),
        })
      )
    );

    const unsolveButton = screen.getByRole('button', { name: /mark as unsolved/i });
    await user.click(unsolveButton);

    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledTimes(1);
      expect(toggleSpy).toHaveBeenCalledWith('q1');
    });
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
