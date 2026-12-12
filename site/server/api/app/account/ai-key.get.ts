import { AI_KEY_PURPOSE, keyStore, storageSecret } from '../../../utils/aikey'
import { decryptForUser } from '../../../utils/sealed'
// What the AI section of Settings shows. Never the key itself: only its last four characters and when it was added.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const row = await keyStore().get(user.id)
  const secret = storageSecret()
  const readable = row && secret ? decryptForUser(secret, AI_KEY_PURPOSE, user.id, row.ciphertext) !== null : true
  return {
    hasKey: Boolean(row),
    last4: row?.last4 ?? null,
    addedAt: row?.added_at ?? null,
    // The stored key cannot be decrypted (EDO_SECRET was changed): the owner has to add it again.
    unreadable: Boolean(row) && !readable,
    canStore: secret !== null,
    owner: user.owner,
    serverKey: user.owner && Boolean((process.env.ANTHROPIC_API_KEY || useRuntimeConfig().anthropicApiKey || '').trim()),
  }
})
