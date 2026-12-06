export interface ReviewSummary { due: number; nextDueAt: string | null; perSession: number }

/** Due-card count shared by the navigation badge and the Today page. */
export function useReviewSummary() {
  const summary = useState<ReviewSummary | null>('review-summary', () => null)
  async function refresh() {
    try {
      summary.value = await api<ReviewSummary>('/api/app/review/summary')
    } catch {
      /* the badge is optional */
    }
  }
  return { summary, refresh }
}
