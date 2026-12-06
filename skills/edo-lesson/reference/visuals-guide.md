# Visuals guide

Use a visual only when it teaches better than text: a flow between components, a state machine, a data shape over time, something the reader should poke at. Do not add one by default. A lesson with no visual is fine.

Allowed files: `.png .jpg .jpeg .gif .webp .svg .mp4 .webm .html`, each under 20 MB (keep far smaller). Paths: `assets/<name>` and `html/<name>`; names use only letters, digits, `.`, `_`, `-`; no dotfiles.

## Diagrams: hand-written SVG in `assets/`

Reference from the body: `![Access token ve refresh token akışı](assets/refresh-flow.svg)`. Alt text in the lesson language, describing what the diagram shows.

Requirements:

- Readable in light and dark themes. Do not use a hard-coded white background with black text. Use a transparent background and colors that work on both, or use `currentColor` for text and strokes, and mid-tone fills.
- Option: embed a style block that adapts:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 160" role="img" aria-label="İstemci sunucuya refresh isteği gönderir">
  <style>
    :root { --fg: #1f2937; --box: #e5e7eb; --accent: #2563eb; }
    @media (prefers-color-scheme: dark) { :root { --fg: #e5e7eb; --box: #374151; --accent: #60a5fa; } }
    text { fill: var(--fg); font: 14px system-ui, sans-serif; }
    .box { fill: var(--box); stroke: var(--accent); stroke-width: 1.5; }
    .line { stroke: var(--accent); stroke-width: 2; fill: none; marker-end: url(#a); }
  </style>
  <defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--accent)"/></marker></defs>
  <rect class="box" x="10" y="50" width="130" height="50" rx="8"/><text x="75" y="80" text-anchor="middle">İstemci</text>
  <rect class="box" x="340" y="50" width="130" height="50" rx="8"/><text x="405" y="80" text-anchor="middle">Sunucu</text>
  <path class="line" d="M140 75H338"/><text x="240" y="68" text-anchor="middle">POST /auth/refresh</text>
</svg>
```

- Always set `viewBox` and no fixed width/height, so it scales on a 360px phone. Keep text at least 12px effective size; at most about 8 boxes; short labels.
- No external fonts, images or scripts. No `<script>` in SVG.
- Check by reading it back: every referenced `id` exists, every tag closes.

## Interactive pages: `html/<name>.html`

For things the reader should manipulate (a slider that changes a timeout, a stepper through an algorithm). Declare in frontmatter:

```yaml
html:
  - file: html/token-timeline.html
    title: Token zaman çizelgesi
```

Requirements (the site shows it in a sandboxed iframe with scripts only, no same-origin):

- One self-contained file: inline `<style>` and `<script>`; no external requests of any kind (no CDN, fonts, fetch, images by URL). No `localStorage`, cookies or parent access; they will not work in the sandbox.
- Works at 360px width: `<meta name="viewport" content="width=device-width, initial-scale=1">`, fluid layout, tap targets at least 40px, no horizontal scroll.
- Respects `prefers-color-scheme`: define colors as CSS variables with a dark override; set explicit `background` and `color`.
- Text in the lesson language. Small: under about 200 lines. Keyboard accessible controls (real `<button>`, `<input type=range>` with `<label>`).
- Mention it in the lesson body ("Aşağıdaki etkileşimli sayfada ...") with what to try.
- No secrets (the secret scan checks `html/*` too).

Skeleton:

```html
<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Token zaman çizelgesi</title>
<style>
  :root { --bg:#fff; --fg:#1f2937; --accent:#2563eb; }
  @media (prefers-color-scheme: dark) { :root { --bg:#111827; --fg:#e5e7eb; --accent:#60a5fa; } }
  body { margin:0; padding:16px; background:var(--bg); color:var(--fg); font:16px/1.5 system-ui, sans-serif; }
  input[type=range] { width:100%; }
</style>
</head>
<body>
  <label for="t">Süre: <output id="o">15</output> dk</label>
  <input id="t" type="range" min="1" max="60" value="15">
  <p id="r"></p>
<script>
  const t = document.getElementById('t'), o = document.getElementById('o'), r = document.getElementById('r');
  function update() { o.textContent = t.value; r.textContent = Math.round(1440 / t.value) + ' yenileme / gün'; }
  t.addEventListener('input', update); update();
</script>
</body>
</html>
```
