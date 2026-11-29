import * as cheerio from 'cheerio';
import { externalHttpClient, ExternalHttpError } from '../../utils/httpClient.js';
import type { PlatformStats } from '../../types/platform.js';

export const syncCodechef = async (username: string): Promise<PlatformStats> => {
  try {
    const html = await externalHttpClient.fetchText(
      `https://www.codechef.com/users/${encodeURIComponent(username)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
        timeoutMs: 10_000,
        retries: 1,
      }
    );

    if (html.includes('Could not find user')) {
      throw new Error('CodeChef user not found');
    }

    const $ = cheerio.load(html);

    const ratingText = $('.rating-number').text().trim();
    let rating = 0;
    if (ratingText && ratingText !== '?') {
      rating = parseInt(ratingText, 10) || 0;
    }

    let maxRating = 0;
    const maxRatingText = $('.rating-header').text();
    const maxMatch = maxRatingText.match(/Highest Rating\s+(\d+)/i);
    if (maxMatch && maxMatch[1]) {
      maxRating = parseInt(maxMatch[1], 10) || 0;
    }

    let solvedCount = 0;
    const solvedText = $('h3:contains("Fully Solved")').text();
    const solvedMatch = solvedText.match(/Fully Solved\s*\((\d+)\)/i);
    if (solvedMatch && solvedMatch[1]) {
      solvedCount = parseInt(solvedMatch[1], 10) || 0;
    }

    return { solvedCount, rating, maxRating };
  } catch (error: any) {
    if (error instanceof ExternalHttpError && error.status === 404) {
      throw new Error('CodeChef user not found');
    }
    if (error?.name === 'AbortError') {
      throw new Error('CodeChef timed out. Please try again.');
    }
    if (error?.message?.includes('not found')) {
      throw error;
    }
    throw new Error('Failed to fetch data from CodeChef. Please try again.');
  }
};
