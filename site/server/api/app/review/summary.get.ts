// Number of cards due now and when the next one is due. Only scheduled (lesson finished) active cards count.
export default defineEventHandler(async (event) => {
  const { db } = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const now = new Date().toISOString()
  const [due, next] = await Promise.all([
    db.from('quiz_cards').select('id', { count: 'exact', head: true }).eq('active', true).not('due_at', 'is', null).lte('due_at', now),
    db.from('quiz_cards').select('due_at').eq('active', true).gt('due_at', now).order('due_at').limit(1),
  ])
  if (due.error) throw due.error
  if (next.error) throw next.error
  return { due: due.count ?? 0, nextDueAt: (next.data[0]?.due_at as string | undefined) ?? null, perSession: REVIEW_SESSION_SIZE }
})
