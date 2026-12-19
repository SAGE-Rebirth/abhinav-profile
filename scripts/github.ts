/** Small GitHub GraphQL client shared by the sync, discover and approve scripts. */
export const OWNER = 'SAGE-Rebirth';

export interface RepoData {
  description: string;
  language: string | null;
  homepage: string | null;
  createdAt: string;
  /** Commits by the owner on the default branch: one [YYYY-MM-DD (UTC), count] pair per active day. */
  days: [string, number][];
}

interface CommitPage {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: { authoredDate: string }[];
}
interface RepoNode {
  description: string | null;
  homepageUrl: string | null;
  createdAt: string;
  isPrivate: boolean;
  primaryLanguage: { name: string } | null;
  defaultBranchRef: { target: { history: CommitPage } } | null;
}

async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const token = process.env.GITHUB_TOKEN;
  if (!token)
    throw new Error('GITHUB_TOKEN is not set. Locally, run: GITHUB_TOKEN=$(gh auth token) make sync');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': 'portfolio-sync',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} ${res.statusText}`);
  const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (body.errors?.length || !body.data) {
    throw new Error(`GitHub query failed: ${body.errors?.map((e) => e.message).join('; ') ?? 'no data'}`);
  }
  return body.data;
}

/** Groups commit timestamps into sorted per-day counts. */
export function countByDay(timestamps: string[]): [string, number][] {
  const days = new Map<string, number>();
  for (const t of timestamps) {
    const day = new Date(t).toISOString().slice(0, 10);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b));
}

export async function fetchOwnerId(): Promise<string> {
  const data = await graphql<{ user: { id: string } }>('query($l:String!){user(login:$l){id}}', { l: OWNER });
  return data.user.id;
}

export async function fetchRepo(name: string, authorId: string): Promise<RepoData> {
  const query = `query($owner:String!,$name:String!,$author:ID!,$after:String){
    repository(owner:$owner,name:$name){
      description homepageUrl createdAt isPrivate primaryLanguage{name}
      defaultBranchRef{target{... on Commit{history(first:100,after:$after,author:{id:$author}){
        pageInfo{hasNextPage endCursor} nodes{authoredDate}}}}}
    }}`;
  const stamps: string[] = [];
  let after: string | null = null;
  for (;;) {
    const data: { repository: RepoNode | null } = await graphql(query, {
      owner: OWNER,
      name,
      author: authorId,
      after,
    });
    const repo = data.repository;
    if (!repo) throw new Error(`Repository ${name} was not found`);
    // A repo made private after approval must not leak onto a public site.
    if (repo.isPrivate) throw new Error(`Repository ${name} is private, so it can't be shown`);
    const history = repo.defaultBranchRef?.target.history;
    stamps.push(...(history?.nodes.map((n) => n.authoredDate) ?? []));
    if (history?.pageInfo.hasNextPage) {
      after = history.pageInfo.endCursor;
      continue;
    }
    return {
      description: repo.description ?? '',
      language: repo.primaryLanguage?.name ?? null,
      homepage: repo.homepageUrl || null,
      createdAt: repo.createdAt.slice(0, 10),
      days: countByDay(stamps),
    };
  }
}

export interface RepoSummary {
  name: string;
  description: string | null;
  url: string;
  topics: string[];
}

/** Public, non-fork, non-empty repositories. */
export async function listRepos(): Promise<RepoSummary[]> {
  interface Page {
    user: {
      repositories: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: {
          name: string;
          description: string | null;
          url: string;
          isEmpty: boolean;
          repositoryTopics: { nodes: { topic: { name: string } }[] };
        }[];
      };
    };
  }
  const query = `query($l:String!,$after:String){user(login:$l){
    repositories(first:100,after:$after,privacy:PUBLIC,isFork:false,ownerAffiliations:OWNER){
      pageInfo{hasNextPage endCursor}
      nodes{name description url isEmpty repositoryTopics(first:20){nodes{topic{name}}}}}}}`;
  const out: RepoSummary[] = [];
  let after: string | null = null;
  for (;;) {
    const { user }: Page = await graphql(query, { l: OWNER, after });
    for (const n of user.repositories.nodes) {
      if (!n.isEmpty) {
        out.push({
          name: n.name,
          description: n.description,
          url: n.url,
          topics: n.repositoryTopics.nodes.map((t) => t.topic.name),
        });
      }
    }
    if (!user.repositories.pageInfo.hasNextPage) return out;
    after = user.repositories.pageInfo.endCursor;
  }
}
