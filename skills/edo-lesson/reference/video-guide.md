# Video guide

0 to 3 YouTube videos per lesson (schema max 8). A lesson with no video is normal. Add one only if it teaches something the text does not (a visual demo, a talk by the author, a clear walkthrough).

## Procedure

1. **Search the web** for the concept (use your web search tool). Search in the lesson language first, then English. Use specific queries: the concept plus a tool name ("jwt refresh token rotation explained").
2. **Choose** by: reputable channel (official project channel, conference talks, well-known educators), clear and recent enough for the version used in the project, length (prefer under 20 minutes, never a multi-hour course), matches the lesson's concept and level. Prefer the lesson language; fall back to English when no good one exists, and say so in `why`.
3. **Copy the URL from the search result.** Never write a URL from memory, never guess an id, never construct one. A plausible-looking but wrong URL is the main failure here.
4. **Verify**: run `edo video check <url> [<url>...]`. It prints the title and channel of each and exits 1 if any does not exist. Only keep URLs that pass. Confirm the printed title matches what you intended; drop mismatches.
5. **Write** each into frontmatter:

```yaml
videos:
  - url: https://www.youtube.com/watch?v=<id from search result>
    title: <title as printed by edo video check>
    channel: <channel as printed by edo video check>
    why: <one sentence, lesson language: what this video adds that the text does not>
```

URL forms accepted: `https://www.youtube.com/watch?v=<11 chars>`, `https://youtu.be/<id>`, `/embed/`, `/shorts/`, `/live/`. `https` only. `why` max 300 chars; `title` max 200.

6. Mention in the lesson body where to watch it (for example "Sorun kısmını anlamak için aşağıdaki videonun ilk 5 dakikası yeter"), not just in frontmatter.

If nothing good is found, write no videos and move on. Do not lower the bar to fill the slot. `edo validate` re-checks each video against YouTube and fails the lesson if one is dead.
