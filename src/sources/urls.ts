import type { Source } from '../core/types.ts';

/** A fixed list of URLs. Each target navigates to its URL and waits for load. */
export function urls(list: string[]): Source {
  return {
    id: 'urls',
    async targets() {
      return list.map((url) => ({
        id: url,
        async open(page) {
          await page.goto(url, { waitUntil: 'load' });
        },
      }));
    },
  };
}
