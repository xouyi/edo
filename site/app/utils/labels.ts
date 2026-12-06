export const STATUS_LABEL = { unread: 'Unread', reading: 'Reading', done: 'Done' } as const
export const LEVEL_LABEL: Record<string, string> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }
export const KIND_LABEL: Record<string, string> = { project: 'Project', research: 'Research' }
export const FEEDBACK_LABEL: Record<string, string> = {
  confused: "I didn't get this",
  note: 'Note',
  request: 'Explain more',
  quiz_miss: 'Missed in quiz',
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
