import * as cheerio from 'cheerio';
import { externalHttpClient, ExternalHttpError } from '../../utils/httpClient.js';
import type { PlatformStats } from '../../types/platform.js';

export const syncGithub = async (username: string): Promise<PlatformStats> => {
  try {
    const html = await externalHttpClient.fetchText(
      `https://github.com/${encodeURIComponent(username)}?action=show&controller=profiles&tab=contributions&user_id=${encodeURIComponent(username)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
          'X-Requested-With': 'XMLHttpRequest',
        },
        timeoutMs: 10_000,
        retries: 1,
      }
    );

    const $ = cheerio.load(html);

    let contributions = 0;
    const contributionText = $('h2.f4.text-normal.mb-2').text();
    const match = contributionText.match(/([\d,]+)\s+contributions/i);

    if (match && match[1]) {
      contributions = parseInt(match[1].replace(/,/g, ''), 10) || 0;
    }

    const activityData: { date: string; count: number }[] = [];
    $('td.ContributionCalendar-day').each((_, el) => {
      const date = $(el).attr('data-date');
      const id = $(el).attr('id');
      if (date && id) {
        const tooltip = $(`tool-tip[for="${id}"]`);
        const text = tooltip.text();
        if (text) {
          let count = 0;
          const countMatch = text.match(/^(\d+|No)\s+contribution/i);
          if (countMatch) {
            count = countMatch[1].toLowerCase() === 'no' ? 0 : parseInt(countMatch[1], 10);
          }
          activityData.push({ date, count });
        }
      }
    });

    return {
      solvedCount: 0,
      rating: 0,
      maxRating: 0,
      contributions,
      activityData,
    };
  } catch (error: any) {
    if (error instanceof ExternalHttpError && error.status === 404) {
      throw new Error('GitHub user not found');
    }
    if (error?.name === 'AbortError') {
      throw new Error('GitHub scrape timed out. Please try again.');
    }
    if (error?.message?.includes('not found')) {
      throw error;
    }
    throw new Error('Failed to fetch data from GitHub. Please try again.');
  }
};
