export const STATUS_LABEL = { unread: 'Okunmadı', reading: 'Okunuyor', done: 'Bitti' } as const
export const LEVEL_LABEL: Record<string, string> = { beginner: 'Başlangıç', intermediate: 'Orta', advanced: 'İleri' }
export const KIND_LABEL: Record<string, string> = { project: 'Proje', research: 'Araştırma' }
export const FEEDBACK_LABEL: Record<string, string> = {
  confused: 'Anlamadım',
  note: 'Not',
  request: 'Daha fazla açıkla',
  quiz_miss: 'Quiz hatası',
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
}
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
