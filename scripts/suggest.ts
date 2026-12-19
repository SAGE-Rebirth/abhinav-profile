import type { Domain, ProjectFile } from './files.ts';

const HINTS: Record<Domain, string[]> = {
  devops: [
    'devops',
    'docker',
    'kubernetes',
    'ci-cd',
    'jenkins',
    'terraform',
    'ansible',
    'nginx',
    'github-actions',
    'prometheus',
    'linux',
    'mlops',
  ],
  cloud: [
    'aws',
    'azure',
    'gcp',
    'google-cloud',
    'cloud',
    'serverless',
    'aws-s3',
    'aws-rds',
    'aws-lambda',
    'cloud-run',
    'mongodb-atlas',
  ],
  ai: [
    'ai',
    'llm',
    'generative-ai',
    'machine-learning',
    'deep-learning',
    'computer-vision',
    'rag',
    'ai-agents',
    'agentic-ai',
    'gemini',
    'nlp',
    'pytorch',
    'yolo',
  ],
};

const ACRONYMS = new Set([
  'ai',
  'api',
  'aws',
  'gcp',
  'ci',
  'cd',
  'iac',
  'iot',
  'llm',
  'ml',
  'nlp',
  'ocr',
  'rag',
  'vr',
  'ar',
]);

const words = (slug: string) =>
  slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w[0]?.toUpperCase() + w.slice(1)));

/** A first guess at a project's entry, for the owner to accept or edit. */
export function suggest(repo: string, topics: string[]): ProjectFile {
  const scored = (Object.keys(HINTS) as Domain[])
    .map((d) => ({ d, n: topics.filter((t) => HINTS[d].includes(t)).length }))
    .filter((s) => s.n > 0)
    .sort((a, b) => b.n - a.n);
  return {
    repo,
    title: words(repo).join(' '),
    domains: scored.length ? scored.map((s) => s.d) : ['devops'],
    tools: topics.slice(0, 5).map((t) => words(t).join(' ')),
  };
}
