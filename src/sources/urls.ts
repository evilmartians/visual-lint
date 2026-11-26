import { errors } from 'playwright';
import type { Source } from '../core/types.ts';

export interface UrlsOptions {
  /**
   * A CSS selector that must match an element before the page counts as ready.
   * Applies to every URL in the list.
   */
  waitFor?: string;
  /**
   * Wait for the network to go idle after load. Default: true. Turn it off for
   * a page that keeps a request open, and give `waitFor` instead.
   */
  networkIdle?: boolean;
  /** Limit for each wait, in milliseconds. Default: 15000. */
  timeout?: number;
}

export const DEFAULT_WAIT_TIMEOUT = 15_000;

/**
 * A fixed list of URLs. Each target navigates to its URL, then waits for the
 * network to go idle, so content a page requests after load is there before it
 * is measured. See docs/decisions/0013-waiting-for-a-page.md.
 */
export function urls(list: string[], options: UrlsOptions = {}): Source {
  const timeout = options.timeout ?? DEFAULT_WAIT_TIMEOUT;
  return {
    id: 'urls',
    async targets() {
      return list.map((url) => ({
        id: url,
        async open(page, { warn }) {
          await page.goto(url, { waitUntil: 'load' });

          if (options.networkIdle !== false) {
            try {
              await page.waitForLoadState('networkidle', { timeout });
            } catch (error) {
              if (!(error instanceof errors.TimeoutError)) throw error;
              // Long polling or a stream: the page may be complete all the same.
              warn(
                `the network was still busy after ${timeout}ms, so the page may have been ` +
                  `measured before it finished rendering`,
              );
            }
          }

          if (options.waitFor === undefined) return;
          try {
            await page.waitForSelector(options.waitFor, { state: 'attached', timeout });
          } catch (error) {
            if (!(error instanceof errors.TimeoutError)) throw error;
            throw new Error(`${url}: "${options.waitFor}" did not appear within ${timeout}ms`);
          }
        },
      }));
    },
  };
}
