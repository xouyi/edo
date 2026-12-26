---
name: edo-lesson
description: Write one short lesson (with quiz) about something in the current codebase, for a developer who let an AI build it and wants to really understand it. Use when the user says "bunu anlamadım", "bana bunu anlat", "ders hazırla", "eğitim hazırla", "bunu öğret", "explain this to me as a lesson", "teach me how this works", "make a lesson about X", or asks to learn a concept, flow or piece of code you just wrote. Not for topics outside the codebase (use edo-research).
---

# edo-lesson

Write one lesson about one concept in this project, in the user's language, in the house style. The user must never need to repeat style instructions: everything is in `reference/`.

## Before you start

1. Read `.edo/config.yaml`. Note `language` (default `tr`), `title`, `slug`. If `.edo/` does not exist, tell the user to run `edo init` and stop.
2. Read `reference/style-guide.md` now. Read `reference/lesson-template.md` and `reference/quiz-guide.md` when you reach those steps.
3. Run `ls .edo/lessons/` and read `title`/`summary` of related lessons so you do not duplicate them and can link forward or back.

## Steps

1. **Find the real code.** Open the files involved. Follow the flow end to end (entry point, the key function, where the result goes). Quote only code you have actually read; note file paths and line ranges. Never teach from memory of how a library "usually" works when you can read the source or the docs in `node_modules` / the web.
2. **Pick the single concept.** One sentence: "After this lesson the user can explain ___ and change ___." If a lesson would run over 15 minutes, split it into several lessons with `order` values and finish the first one only; tell the user the others are proposed (or add them to `.edo/backlog.md`, see `edo-backlog`).
3. **Pick the starting point.** Decide what a working developer already knows that this concept builds on. Start there.
4. **Scaffold.** `edo new <slug>` with a kebab-case slug of at most 80 chars, specific ("jwt-refresh-flow", not "auth"). Never rename a slug later. Do not pass flags other than the slug.
5. **Write `lesson.md`** in the configured language, following the style guide order and the template's frontmatter. Set `minutes` honestly (about 200 words per minute of prose; code and exercises add time), maximum 15 for new lessons. Set `kind: project`, `created` to today.
6. **Write `quiz.yaml`** per `reference/quiz-guide.md`: 3 to 5 questions that test application.
7. **Videos (optional).** Only when a good video genuinely helps. Follow `reference/video-guide.md` exactly: search the web, then `edo video check`. Zero videos is a fine answer.
8. **Visuals (optional).** Only when a picture or interactive page teaches better than text. Follow `reference/visuals-guide.md`.
9. **Validate.** First check: every call I explain appears as real code with its path. Then run `edo validate <slug>`. Fix every issue it prints (schema, missing files, secret scan, dead video URLs) and re-run until exit code 0. Do not suppress the secret scan with `edo:allow-secret` unless the line is a deliberately fake example; prefer rewriting it.
10. **Publish or hand over.**
    - If the user asked to publish, or the project instructions (CLAUDE.md / AGENTS.md) say to push automatically: `edo push <slug>`.
    - Otherwise do not push. Tell the user, in their language and in one or two sentences: the lesson `<slug>` is ready in `.edo/lessons/<slug>/`, and `edo push <slug>` publishes it.

## Rules

- `.edo/` is the source of truth. Edit lessons only there.
- The site's tutor sees only the lesson text, never the code. So every function, call, query, config or flow you explain from this project is shown as real code from the repository: copied verbatim (no paraphrase, no pseudo-code), in a fenced block with a language tag, preceded by its path and line range (`server/utils/embeddings.ts:12-31`).
- Trim to the lines that matter (about 25 per block, as the style guide says) and mark omissions with `// ...` (or that language's comment). Never alter names, parameters or argument order.
- A call that crosses a boundary (HTTP request, database/RPC call, SDK call) is shown from both sides when both are in the repo: the call site and what it calls (e.g. the SQL function signature).
- If the code makes the lesson too long, split the topic into two lessons; do not drop the code.
- Never paste secrets, tokens or `.env` values into a lesson, quiz or html page; use obvious placeholders (`YOUR_API_KEY`). This beats "verbatim": replace a literal secret in quoted code and say you did.
- Do not claim the user "should already know" the thing being taught.
- Do not change application code while writing a lesson, unless the user asks. If you find a bug while researching the lesson, mention it in chat, not silently in the lesson.
- Tick off the matching line in `.edo/backlog.md` if the lesson came from there (`- [x]`).
- Final chat message: slug, title, minutes, number of quiz questions, whether pushed. No recap of the lesson itself.

## Reference files

- `reference/style-guide.md` house style (read first, always)
- `reference/lesson-template.md` frontmatter and body skeleton
- `reference/quiz-guide.md` quiz rules and example
- `reference/video-guide.md` finding and verifying videos
- `reference/visuals-guide.md` SVG diagrams and interactive html pages
