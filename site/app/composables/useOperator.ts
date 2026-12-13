/** Who runs this deployment, for the Terms and Privacy pages. Set on the server from EDO_OPERATOR_NAME and EDO_CONTACT_EMAIL (plugins/operator.ts). */
export function useOperator() {
  return useState<{ name: string; email: string }>('edo-operator', () => ({ name: '', email: '' }))
}
