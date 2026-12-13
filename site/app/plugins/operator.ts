// Read from the server environment at request time (not baked into the build), like the sign-up mode: the same build can be
// run by anyone, and the legal pages must name whoever runs this copy.
export default defineNuxtPlugin(() => {
  if (!import.meta.server) return
  const cfg = useRuntimeConfig()
  useOperator().value = {
    name: (process.env.EDO_OPERATOR_NAME || cfg.edoOperatorName || '').trim().slice(0, 120),
    email: (process.env.EDO_CONTACT_EMAIL || cfg.edoContactEmail || '').trim().slice(0, 200),
  }
})
