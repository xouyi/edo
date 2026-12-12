import { keyStore } from '../../../utils/aikey'
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  await keyStore().remove(user.id)
  return { hasKey: false }
})
