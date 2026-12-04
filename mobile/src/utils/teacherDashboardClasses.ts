type DashboardClassesApi = {
  get: (url: string) => Promise<{ data: { classes?: Array<{ name?: string | null }> } }>;
};

export function getTeacherDashboardClassNames(data: { classes?: Array<{ name?: string | null }> }): string[] {
  return [...new Set((data.classes ?? [])
    .map(item => String(item.name ?? '').trim())
    .filter(Boolean))];
}

/** Starts an authoritative dashboard class request. Cleanup makes it safe to switch
 * authenticated users while an earlier request is still in flight. */
export function startTeacherDashboardClassesLoad(
  api: DashboardClassesApi,
  onSuccess: (classNames: string[]) => void,
  onError: (message: string) => void,
): () => void {
  let cancelled = false;
  void api.get('/academic/classes')
    .then(({ data }) => {
      if (!cancelled) onSuccess(getTeacherDashboardClassNames(data));
    })
    .catch(() => {
      if (!cancelled) onError('Could not load your approved classes. Check your connection and retry.');
    });
  return () => { cancelled = true; };
}
