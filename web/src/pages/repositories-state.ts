/**
 * Navigation state for links that lead to Repositories in order to edit one:
 * its editor is then already open. Repositories clears it after reading it,
 * so a reload or Back does not open the editor again.
 */

export function editRepositoryState(repoId: string) {
  return { editRepository: repoId };
}

export function repositoryToEdit(state: unknown): string | null {
  if (typeof state !== "object" || state === null) return null;
  const { editRepository } = state as { editRepository?: unknown };
  return typeof editRepository === "string" ? editRepository : null;
}
