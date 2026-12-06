# Lesson template

`edo new <slug>` creates a starting file; make it look like this. Frontmatter is validated by `lessonFrontmatterSchema`.

Field limits: `title` 1-120 chars; `summary` 1-300 (one or two sentences, shown on cards); `tags` max 10, each max 40 chars, lowercase; `level` is `beginner` | `intermediate` | `advanced`; `minutes` integer 1-20; `kind` is `project` | `research`; `order` number (use for series); `videos` max 8 (aim for 0-3); `html` max 8; `sources` max 20 (required in practice for `research`); `created` and `updated` are `YYYY-MM-DD`.

Omit fields you do not use (`order`, `videos`, `html`, `sources`, `updated`). Quote strings that contain `:` or start with a special character.

## Example (Turkish, kind: project)

````markdown
---
title: "Refresh token akışı: oturum neden kendiliğinden yenilenir"
summary: "Access token 15 dakikada ölür ama kullanıcı giriş ekranı görmez. Bunu sağlayan refresh akışını, projedeki gerçek koduyla adım adım görürsün."
tags: [auth, jwt, http]
level: intermediate
minutes: 12
kind: project
created: 2026-12-06
---

## Sorun

Kullanıcı uygulamayı açık bırakıp öğle yemeğine gitti. Döndüğünde bir tıkla ...

## Fikir

...

## Burada nasıl çalışıyor

`src/auth/refresh.ts` içinde:

```ts
export async function refresh(req: Request) {
  // ...
}
```

...

## En küçük çalışan örnek

...

## Sık yapılan hatalar

...

## Kendin dene

...

## Özet

- ...
- ...
- ...
````

## Frontmatter variants

Series lesson (research):

```yaml
kind: research
order: 2
level: beginner
sources:
  - url: https://raft.github.io/raft.pdf
    title: "In Search of an Understandable Consensus Algorithm"
```

With a video and an interactive page (the `url` must be a real video that passed `edo video check`; the id below is a placeholder shape only, never copy it):

```yaml
videos:
  - url: https://www.youtube.com/watch?v=<11-char-id-from-your-search>
    title: "<title as printed by edo video check>"
    channel: "<channel as printed by edo video check>"
    why: "<one sentence in the lesson language>"
html:
  - file: html/token-timeline.html
    title: "Token zaman çizelgesi"
```

Rules: `html[].file` must match `html/<name>.html` and the file must exist. Files under `assets/` need no frontmatter entry, only a reference in the body.
