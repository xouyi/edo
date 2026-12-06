import type { MeResponse } from '@edo/format'

export default defineApiHandler((_event, auth): MeResponse => ({
  user: { id: auth.userId, email: auth.email },
  key: { name: auth.keyName, prefix: auth.keyPrefix },
}))
