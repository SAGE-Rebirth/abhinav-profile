import type { Domain } from './building.ts';

export const DISTRICTS = ['devops', 'cloud', 'agents', 'vision', 'edge'] as const;
export type District = (typeof DISTRICTS)[number];

export const DISTRICT_NAMES: Record<District, string> = {
  devops: 'DevOps',
  cloud: 'Cloud',
  agents: 'AI agents',
  vision: 'Vision',
  edge: 'Edge & robots',
};

/** Where a project goes when its file doesn't name a district. */
export const HOME: Record<Domain, District> = { devops: 'devops', cloud: 'cloud', ai: 'agents' };

/** Light colours as 0 to 255, for canvas and WebGL. They match the tints in global.css. */
export const TINT: Record<District, [number, number, number]> = {
  devops: [255, 176, 104],
  cloud: [124, 168, 255],
  agents: [118, 232, 202],
  vision: [178, 142, 255],
  edge: [255, 138, 166],
};
