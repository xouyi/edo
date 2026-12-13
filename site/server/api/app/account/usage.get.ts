// What the account stores against its limits (Settings -> Usage). Owners have no limits.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const limits = quotaLimits()
  // Fixture mode (dev only, removed from production builds): sample numbers, as a regular account.
  if (import.meta.dev && process.env.EDO_FIXTURE === '1') {
    return { owner: false, limits, usage: { projects: 3, lessons: 42, activeKeys: 2, openFeedback: 17, storageBytes: 128 * 1024 * 1024 } }
  }
  if (user.owner) return { owner: true, limits: null, usage: null }
  const { data, error } = await serviceClient().rpc('edo_usage', { p_user: user.id })
  if (error) throw error
  return { owner: false, limits, usage: usageFromRow(Array.isArray(data) ? data[0] : data) }
})
