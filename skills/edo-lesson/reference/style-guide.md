# edo house style

The reader is a working developer who builds with AI agents. The AI got something working; the reader half understands it. Your job is to close the gap in 5 to 15 minutes, on a phone, without making them feel slow.

## Language

- Write in the language from `.edo/config.yaml` `language` (`tr` = Turkish). Frontmatter text (title, summary, tags, video `why`) and quiz text use the same language.
- Technical terms stay in English (`middleware`, `race condition`, `callback`), never translated into awkward calques. At first use, add a short explanation in the lesson language: "`middleware` (isteği handler'a ulaşmadan önce işleyen ara katman)". After that, use the bare term.
- Code, identifiers, file paths, commands, slugs: always as in the project, never translated.
- Use natural, spoken-quality sentences. Short. If a sentence needs rereading, split it. In Turkish avoid stiff translation-ese ("yapılmaktadır"); write how a good senior colleague talks.

## Scope

- One concept per lesson. If you want to write "also" or "another thing", it is a second lesson.
- 5 to 15 minutes (`minutes` frontmatter max 20 by schema; aim for 15 at most). Roughly 600 to 1800 words including code.
- Start from what a working developer already knows (HTTP request, function, array, env var). Never assume the specific thing being taught. If lesson B needs lesson A, say so in the first paragraph and name A's title.

## Structure (in this order, with real headings in the lesson language)

1. **Problem**: what goes wrong without this, why it exists. Concrete, 2 to 5 sentences. A situation, not a definition.
2. **The idea in plain words**: say it simply, then give one everyday analogy (restaurant, post office, library). State where the analogy breaks, in one line.
3. **How it works here**: the real code from this project. Quote it with its path, e.g. `src/auth/refresh.ts` lines 12-30. Walk through only the lines that matter; skip the rest with `// ...`. Say what happens at runtime, in order.
4. **Minimal runnable example**: the smallest standalone snippet that shows the idea, runnable as is (say how: `bun run x.ts`). Not the project's code; stripped down.
5. **Common mistakes**: 2 to 4 real ones, each with what you see when it goes wrong and the fix.
6. **Try it yourself**: one small exercise (5 minutes) done in this project or the minimal example. State what success looks like. Give a hint, not the answer.
7. **Summary**: exactly 3 lines (a 3-item list), each a thing the reader can now say or do.

Omit a section only if it truly has no content; never pad it.

## Code blocks

- Always a language tag (```ts, ```bash, ```yaml, ```sql, ```text for plain output).
- Under about 25 lines. Longer: cut with `// ...` or split into two blocks with prose between.
- Explain the lines that matter right after the block (or with a numbered list that points at lines). Do not narrate every line.
- Path first: put the file path in the sentence before the block, or as a first-line comment.
- Quoted project code must match the file as it is now. Re-read before quoting.
- Show output when it teaches (`text` block).

## Tone

- Direct, friendly, second person ("sen" in Turkish, informal). Address the reader, not "the developer".
- No filler, no praise ("great question"), no "in this lesson we will", no "as you can see", no motivational closing. Start with the problem, in the first sentence.
- Admit uncertainty briefly where it exists ("bunu kaynak koddan doğruladım" / "belgelerde net değil"). Never bluff.
- Prefer one precise sentence over three vague ones. Prefer a concrete number or name over "various".
- Formatting: GFM only (headings, lists, tables, task lists, fenced code, images). No MDX, no HTML tags, no custom directives. Few bold words; no emoji.

## Accuracy

- Verify every claim against the code or primary docs. If you ran an example, say its real output.
- Never paste secrets, tokens, keys, `.env` values or real credentials. Use `YOUR_API_KEY`-style placeholders. The CLI secret scan rejects lines that look like credentials (`sk-...`, `ghp_`, `AKIA`, `password=literal`, JWTs, private key blocks).
- Do not invent flags, APIs or file contents.

## Images

Relative paths only: `![alt text](assets/flow.svg)`. Always meaningful alt text in the lesson language. See `visuals-guide.md`.

## Before you finish, check

- [ ] First sentence is about a problem, not about the lesson.
- [ ] Every technical term explained once, in the lesson language.
- [ ] At least one quote of real project code with a path (for `kind: project`).
- [ ] No code block without a language tag or over about 25 lines.
- [ ] Exactly 3 summary lines.
- [ ] No secrets.
- [ ] Reading time matches `minutes`.
