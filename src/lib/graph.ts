export interface GraphNode {
  id: string;
  tools: string[];
}
export interface Edge {
  a: number;
  b: number;
  shared: string[];
}

/**
 * Links projects that share tools. A rare shared tool says more than a common one, so each
 * node keeps only its strongest few links and the graph stays readable.
 */
export function buildEdges(nodes: GraphNode[], perNode = 3): Edge[] {
  const uses = new Map<string, number>();
  for (const n of nodes) for (const t of n.tools) uses.set(t, (uses.get(t) ?? 0) + 1);

  const all: (Edge & { weight: number })[] = [];
  nodes.forEach((n, a) => {
    for (let b = a + 1; b < nodes.length; b++) {
      const shared = n.tools.filter((t) => nodes[b]?.tools.includes(t));
      if (shared.length)
        all.push({ a, b, shared, weight: shared.reduce((w, t) => w + 1 / (uses.get(t) ?? 1), 0) });
    }
  });
  all.sort((x, y) => y.weight - x.weight || x.a - y.a || x.b - y.b);

  const degree = new Array<number>(nodes.length).fill(0);
  const kept: Edge[] = [];
  for (const { a, b, shared } of all) {
    // Kept if either end still has room, so no project loses its only link.
    if ((degree[a] ?? 0) >= perNode && (degree[b] ?? 0) >= perNode) continue;
    degree[a] = (degree[a] ?? 0) + 1;
    degree[b] = (degree[b] ?? 0) + 1;
    kept.push({ a, b, shared });
  }
  return kept;
}
