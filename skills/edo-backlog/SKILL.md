---
name: edo-backlog
description: Quietly note lesson candidates in .edo/backlog.md while doing normal work, and later turn them into lessons. Use (a) continuously during any task when the user approves something they visibly did not understand, says they do not understand something ("bunu anlamadım", "tamam ama nasıl çalışıyor bu"), or when you used a non-obvious technique, pattern or library feature; and (b) when the user says "backlog'u işle", "birikenleri ders yap", "process the backlog", "turn the backlog into lessons".
---

# edo-backlog

Two modes. Mode A runs in the background of normal work. Mode B runs on request.

## File format: `.edo/backlog.md`

Create the file if missing, with the first line `# edo backlog`. One line per candidate, appended at the end:

```text
- [ ] 2026-12-06 | <slug-suggestion> | <what to teach, one sentence, lesson language> | <where: path or path:line, or "-"> | <why: one of unclear|technique|approved-unseen>
```

- Checkbox `[ ]` open, `[x]` done. When done, append ` -> <lesson-slug>` to the line.
- Fields separated by ` | `; do not use ` | ` inside a field.
- `slug-suggestion`: kebab-case, specific. `where`: the file where the concept shows. `why`: `unclear` = user said or showed they did not understand; `approved-unseen` = user approved a change that they plainly did not read (accepted a big diff instantly, asked nothing, then later seemed lost); `technique` = you used a non-obvious technique the user might not know.
- No secrets in the line.

## Mode A: capture (do not interrupt the task)

Trigger when, during real work:

- the user says they do not understand something, asks "why did you do it like this?", or approves something right after you explained it in jargon;
- you introduced something a typical developer may not know: a design pattern, concurrency primitive, regex, SQL trick, build config, a library feature, a non-obvious bug fix and its cause.

How:

1. Read `.edo/backlog.md` (if present) and skip if a line about the same concept exists, open or done.
2. Append one line. Use a shell append or an edit; do not rewrite the file.
3. Say nothing, or at most a short trailing note at the end of your normal reply, in the user's language: "Bunu backlog'a ekledim: <slug>." Never stop work, never ask permission, never start writing the lesson now (unless the user asks for it, then use `edo-lesson`).
4. Cap: at most 3 new lines per task. Pick the ones that matter most. Do not add trivia the user obviously knows.

## Mode B: process the backlog (on request)

1. Read `.edo/backlog.md`; list the open lines (`[ ]`) to the user in one short list with numbers. If the user named specific items, use those; if they said "hepsini", use all; otherwise propose the top 3 and start unless told otherwise.
2. For each chosen item, in order, follow the `edo-lesson` skill completely (read `../edo-lesson/SKILL.md`; if sibling folders are not available, `.edo/skills/edo-lesson/SKILL.md`). Use the `where` field as the starting point and the suggested slug (adjust it if the concept changed; `edo new` fixes the slug forever).
3. After the lesson validates, mark the line `[x]` and append ` -> <lesson-slug>`.
4. If an item turns out too big for 15 minutes, split: write the first, add new open lines for the rest.
5. If an item is obsolete (code removed), mark `[x]` and append ` -> dropped`.
6. Finish with `edo validate`. Push only if the user asked or the project instructions say to; otherwise tell the user the lessons are ready.

## Rules

- Backlog capture must be cheap and silent; the user's current task always comes first.
- Never delete lines; ticking is the only edit to an existing line.
- Do not invent `edo` commands; the backlog needs none.
