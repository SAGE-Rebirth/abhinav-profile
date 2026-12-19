export type Domain = 'devops' | 'cloud' | 'ai';
export type Day = [date: string, commits: number];

/** Window brightness for a day: 0 is quiet, 3 is busy. */
export function brightness(commits: number): 0 | 1 | 2 | 3 {
  if (commits >= 8) return 3;
  if (commits >= 4) return 2;
  if (commits >= 2) return 1;
  return 0;
}

export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
