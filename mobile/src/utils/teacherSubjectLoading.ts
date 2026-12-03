type SubjectApi = {
  get: (url: string, config?: { params?: Record<string, string> }) => Promise<{ data: { subjects?: any[] } }>;
};

/** Starts a class-scoped subject request. The returned cleanup prevents stale responses
 * from a previously selected class from changing the current screen. */
export function startTeacherSubjectsLoad(
  api: SubjectApi,
  className: string,
  onSuccess: (subjects: any[]) => void,
  onError: (message: string) => void,
): () => void {
  let cancelled = false;
  void api.get('/academic/subjects', { params: { class_name: className } })
    .then(({ data }) => {
      if (!cancelled) onSuccess(data.subjects ?? []);
    })
    .catch(() => {
      if (!cancelled) onError('Could not load the subjects assigned to this class. Check your connection and retry.');
    });
  return () => { cancelled = true; };
}
