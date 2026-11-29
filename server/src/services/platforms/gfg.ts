import * as cheerio from 'cheerio';
import { externalHttpClient, ExternalHttpError } from '../../utils/httpClient.js';
import type { PlatformStats } from '../../types/platform.js';

export const syncGfg = async (username: string): Promise<PlatformStats> => {
  try {
    const html = await externalHttpClient.fetchText(
      `https://www.geeksforgeeks.org/user/${encodeURIComponent(username)}/`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
        timeoutMs: 10_000,
        retries: 1,
      }
    );

    if (html.includes("User Doesn't Exist") || html.includes('Page Not Found')) {
      throw new Error('GeeksForGeeks user not found');
    }

    const $ = cheerio.load(html);

    let solvedCount = 0;
    let rating = 0;

    const problemSolvedText = $('.problem-solved-count').text() || $('div:contains("Problems Solved")').text();
    const match = problemSolvedText.match(/(?:Problems Solved|Total Problem Solved).*?(\d+)/i);

    if (match && match[1]) {
      solvedCount = parseInt(match[1], 10) || 0;
    } else {
      const scoreCards = $('.score_card_value');
      if (scoreCards.length >= 2) {
        solvedCount = parseInt($(scoreCards[1]).text().trim(), 10) || 0;
      }
    }

    const scoreText = $('.score_card_value').first().text().trim();
    if (scoreText && !Number.isNaN(parseInt(scoreText, 10))) {
      rating = parseInt(scoreText, 10);
    }

    return { solvedCount, rating, maxRating: rating };
  } catch (error: any) {
    if (error instanceof ExternalHttpError && error.status === 404) {
      throw new Error('GeeksForGeeks user not found');
    }
    if (error?.name === 'AbortError') {
      throw new Error('GeeksForGeeks timed out. Please try again.');
    }
    if (error?.message?.includes('not found')) {
      throw error;
    }
    throw new Error('Failed to fetch data from GeeksForGeeks. Please try again.');
  }
};
