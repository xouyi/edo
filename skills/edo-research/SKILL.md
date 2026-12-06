---
name: edo-research
description: Learn a topic from scratch that is not in any codebase, as a short series of lessons built from primary web sources. Use when the user says "şunu öğrenmek istiyorum", "bana X'i sıfırdan öğret", "X hakkında eğitim hazırla", "araştır ve ders hazırla", "learn X from scratch", "research X and teach me", "make a course on X". For something that exists in the current code use edo-lesson instead.
---

# edo-research

Research a topic on the web, plan a series of 3 to 7 lessons, and write them in the house style. The project folder for this topic is its own `.edo/` project (for example a folder `learn-raft/` with `edo init` done).

## Before you start

1. Read `.edo/config.yaml` for `language` (default `tr`). If there is no `.edo/`, tell the user to run `edo init` in a folder for this topic and stop.
2. Read `../edo-lesson/reference/style-guide.md` and `../edo-lesson/reference/lesson-template.md`. (If your agent loaded this skill without its sibling folders, read the same files from `.edo/skills/edo-lesson/reference/`.)
3. Ask at most one question if needed: the user's goal and current level ("neden öğreniyorsun, ne biliyorsun?"). If the request already says, do not ask.

## Steps

1. **Research from primary sources.** Use web search and fetch. Prefer: the specification or paper, the official documentation, the author's own talks/posts, the reference implementation's source. Use tutorials and blogs only to find angles, never as the sole source of a fact. Read the pages; do not rely on search snippets or memory. Note for each source the URL and title. Cross-check any number, version or date claim against a second source or the primary one.
2. **Plan the series: 3 to 7 lessons.** Each lesson one concept, 5 to 15 minutes, building on the previous. Start from what a working developer already knows. Order by dependency. Give each a kebab-case slug with a shared prefix (`raft-leader-election`), a one-line summary, a level, and which sources it uses.
3. **Show the outline and wait.** Present the outline to the user in their language: numbered list of title, slug, one-sentence promise, minutes. Ask whether to go ahead or change it. Do not write lesson bodies before the user approves, unless they said "just do it" / "sormadan yaz".
4. **Write each lesson**, in order, one at a time:
   - `edo new <slug>`
   - frontmatter: `kind: research`, `order: <1..n>` (same sequence as the outline), `level`, `minutes`, `created` today, and `sources` listing every source actually used for that lesson (`url` + `title`, max 20). Do not list sources you did not read.
   - body per the style guide. There is no project code, so section "how it works here" becomes "how it works in practice": quote the spec or reference implementation briefly with attribution, and give a minimal runnable example you have actually run when possible. Paraphrase sources; never paste long passages.
   - `quiz.yaml` per `../edo-lesson/reference/quiz-guide.md`.
   - optional videos per `../edo-lesson/reference/video-guide.md`; optional visuals per `../edo-lesson/reference/visuals-guide.md`. Research topics often benefit from one diagram.
   - first paragraph of lessons 2..n names the lesson it builds on; last line of each lesson but the last points to the next title.
5. **Validate all**: `edo validate`. Fix every issue and re-run until exit 0.
6. **Publish or hand over**: `edo push` only if the user asked to publish or the project instructions say to push automatically; otherwise say the series is ready and `edo push` publishes it. Final message: the outline with slugs, total minutes, anything uncertain in the sources.

## Rules

- Slugs are permanent; choose them carefully when planning.
- Be honest about contested or unclear points ("kaynaklar burada ayrışıyor"); say so in the lesson instead of picking silently.
- Never paste secrets or copyrighted long text. Short quotes with the source named, otherwise your own words.
- Do not invent `edo` flags. Use only `edo new`, `edo validate`, `edo push`, `edo video check`.
- Adding a lesson to an existing series later: pick a unique `order` (fractions are allowed, such as `2.5`) rather than renumbering the others.
