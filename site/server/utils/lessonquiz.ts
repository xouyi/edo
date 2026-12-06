import type { Question } from '@edo/format'
import type { LessonContext } from './ai'
import { questionsOf } from './quizgrade'
import type { SessionUser } from './session'

/** The newest version of a lesson as the tutor and the quiz need it. Quiz cards follow the newest version. */
export async function currentVersion(user: SessionUser, lesson: { id: string; current_version_id: string | null; version: number }, language?: string) {
  if (!lesson.current_version_id) throw createError({ statusCode: 404, statusMessage: 'not found' })
  const { data, error } = await user.db
    .from('lesson_versions')
    .select('frontmatter, body, quiz')
    .eq('id', lesson.current_version_id)
    .eq('user_id', user.id)
    .single()
  if (error) throw error
  const fm = data.frontmatter as { title: string; summary: string }
  const questions: Question[] = questionsOf(data.quiz)
  const context: LessonContext = { title: fm.title, summary: fm.summary, body: data.body as string, questions, language }
  return { version: lesson.version, questions, context }
}
