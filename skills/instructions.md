## edo: lessons for things the user does not fully understand

This project uses edo. Lessons live in `.edo/lessons/<slug>/` (`lesson.md`, `quiz.yaml`); project settings (including the lesson `language`) are in `.edo/config.yaml`; lesson candidates go to `.edo/backlog.md`.

Skills (in your agent's skills folder; if it has none, read `.edo/skills/<name>/SKILL.md`):

- `edo-lesson`: write one lesson about something in this codebase. Use when the user says "bunu anlamadım", "bana bunu anlat", "ders hazırla", "eğitim hazırla".
- `edo-research`: learn a topic from scratch on the web, as a series of lessons.
- `edo-backlog`: while working, when the user approves something they did not understand or you use a non-obvious technique, silently append a one-line candidate to `.edo/backlog.md`. On "backlog'u işle", turn entries into lessons.
- `edo-revise`: "geri bildirimleri işle": pull feedback, revise lessons, push, resolve.

Rules:

- `.edo/` is the source of truth for lessons. Never write lessons anywhere else.
- Lessons are published with `edo push` (run `edo validate` first and fix every issue). Push only when the user asks or says to push automatically.
- Never put secrets or `.env` values in a lesson.
- Do not interrupt a task to write a lesson; note a backlog line and continue.
