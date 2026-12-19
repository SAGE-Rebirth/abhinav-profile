export type Domain = 'devops' | 'cloud' | 'ai';
export type Day = [date: string, commits: number];

/** Window brightness for a day: 0 is quiet, 3 is busy. */
export function brightness(commits: number): 0 | 1 | 2 | 3 {
  if (commits >= 8) return 3;
  if (commits >= 4) return 2;
  if (commits >= 2) return 1;
  return 0;
}

/** Sprite names from the ground up, without the plinth and roof. The oldest day is the ground floor. */
export function floorPieces(style: Domain, days: Day[]): string[] {
  return days.map(([date, n]) => {
    // The day of the month picks the facade variant, so a tower never changes between builds.
    const variant = Number(date.slice(8)) % 2 ? 'a' : 'b';
    return `${style}-floor-${brightness(n)}${variant}`;
  });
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
