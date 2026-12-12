# edo skills

Agent-neutral skill folders (`<name>/SKILL.md` + reference files) that teach a coding agent to write edo lessons in the house style, so the user never repeats the instructions. `edo init` / `edo update` copy them; `manifest.json` says where. The manifest `version` always equals the CLI version (`cli/package.json`); `edo init` / `edo update` record it as `skills:` in `.edo/config.yaml`. The npm package ships a copy of this folder (made by `bun run build:cli`, without this README).

| Skill | Does |
| --- | --- |
| `edo-lesson` | One lesson + quiz about something in the current codebase. Holds the shared references (`edo-lesson/reference/`: style guide, lesson template, quiz guide, video guide, visuals guide). |
| `edo-research` | Researches a topic from scratch on the web, shows an outline, writes a 3-7 lesson series (`kind: research`). |
| `edo-backlog` | Silently notes lesson candidates in `.edo/backlog.md` during normal work; turns them into lessons on request. |
| `edo-revise` | `edo pull`, revises lessons from feedback, `edo push --message`, `edo feedback resolve`. |

`edo-research`, `edo-backlog` and `edo-revise` read the shared references via `../edo-lesson/reference/...`. This works because every skill is copied as a sibling folder (into the agent's skills dir, or `.edo/skills/`). The CLI must therefore always install all four together. `instructions.md` is the block inserted between the `edo:start`/`edo:end` markers in each agent's instructions file.

## Per-agent install locations (verified 2026-12-06)

| Agent | Skills dir (project) | Instructions file | Sources |
| --- | --- | --- | --- |
| Claude Code | `.claude/skills/<skill>/SKILL.md` | `CLAUDE.md` | https://code.claude.com/docs/en/skills , https://code.claude.com/docs/en/memory |
| OpenAI Codex CLI | `.agents/skills/<skill>/SKILL.md` (scanned from cwd up to repo root) | `AGENTS.md` (from project root down to cwd) | https://developers.openai.com/codex/skills (redirects to https://learn.chatgpt.com/docs/build-skills), https://developers.openai.com/codex/guides/agents-md (redirects to https://learn.chatgpt.com/docs/agent-configuration/agents-md) |
| Google Antigravity | `.agents/skills/<skill>/SKILL.md` (`.agent/skills` still works for backward compatibility) | `AGENTS.md` (also `GEMINI.md` and `.agents/rules/*.md`) | https://antigravity.google/docs/skills , https://antigravity.google/docs/rules |

All three use the same `SKILL.md` folder convention (YAML frontmatter with `name` and `description`), so no format conversion is needed. Antigravity's global skills path differs between its docs and codelabs, but only the project-level path is used here.

## Adding another agent

1. Find the agent's official docs for project-level skills and instructions. If it has no `SKILL.md`-style mechanism, use `"skillsDir": null` (the CLI then copies skills to `.edo/skills/`).
2. Add an entry under `agents` in `manifest.json` with `skillsDir` and `instructionsFile`, and add the agent name to `AGENTS` in `packages/format/src/schema.ts` (see also `CONTRIBUTING.md`).
3. Add a row to the table above with the documentation URL and date.
4. If the agent needs a different file format (rules or workflow files), do not fork the skills: convert at install time or point its instructions file at `.edo/skills/`.
