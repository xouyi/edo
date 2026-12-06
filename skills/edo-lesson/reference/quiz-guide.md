# Quiz guide

`quiz.yaml` sits next to `lesson.md`. It feeds spaced repetition, so questions must still make sense weeks later, without the lesson open.

## Rules

- 3 to 5 questions (schema allows 1-20; stay in 3-5).
- Test understanding and application, not recall of the lesson's wording. Good: "What happens if X is missing?", "Which change fixes this snippet?", "Why is Y used here instead of Z?". Bad: "Which word did the lesson use for ...?".
- Mix types: at least one `single`, one `multi` or `open`; usually two `single`, one `multi`, one `open`.
- Self-contained: include any tiny code snippet in the prompt (YAML block scalar `|`). Do not write "in the example above".
- Wrong options must be plausible mistakes a real developer would make, not jokes. Keep options similar in length; do not make the correct one the longest.
- Every question has an `explanation` (max 2000): why the right answer is right and why the tempting wrong one fails. 1-3 sentences.
- Written in the lesson language (code stays code).
- Ids: kebab-case, descriptive (`why-refresh-token-rotates`), unique in the file, max 80 chars. **Ids are permanent.** Spaced-repetition state is keyed by them. Never renumber, reuse or rename an id; when revising, edit the prompt and keep the id. Add a new id for a new question; remove a question only if it is wrong.

## Fields and limits

- `id` slug; `prompt` 1-1000 chars; `explanation` optional, max 2000.
- `single`: `options` 2-6 strings (each max 500), `answer` zero-based index (integer).
- `multi`: `options` 2-8, `answer` list of unique zero-based indexes, at least one. Say "birden fazla seçenek doğru" in the prompt.
- `open`: `answer` is a reference answer (max 2000) that an AI grader compares the learner's free text with. Write the key points a correct answer must contain, in 1-3 sentences.
- Answer indexes must be inside `options`. Put the correct single answer at varying positions.

## Example (Turkish)

```yaml
questions:
  - id: why-access-token-short-lived
    type: single
    prompt: Access token neden 15 dakika gibi kısa ömürlü tutulur?
    options:
      - Sunucu belleği dolmasın diye
      - Çalınırsa saldırganın kullanabileceği süre sınırlı kalsın diye
      - Tarayıcı 15 dakikadan uzun cookie saklayamaz diye
      - Refresh token'ın yerini tutsun diye
    answer: 1
    explanation: Token'ı sunucu saklamaz; imzası doğrulanır. Kısa ömür, çalınma durumunda zararı sınırlar. Cookie süresi ayrı bir konudur.

  - id: refresh-request-failure-causes
    type: multi
    prompt: |
      Bu istek 401 döndü:

      ```http
      POST /auth/refresh
      Cookie: refresh=abc
      ```

      Hangileri bunun olası nedenleridir? (birden fazla seçenek doğru)
    options:
      - Refresh token süresi dolmuş
      - Refresh token daha önce kullanılıp rotasyonla geçersiz olmuş
      - İstek POST yerine GET ile atılmış olsaydı 401 yerine 405 gelirdi
      - Access token süresi dolmuş olduğu için refresh reddedilir
    answer: [0, 1]
    explanation: Refresh, access token'a bağlı değildir; tam da o süre dolunca kullanılır. Süresi dolmuş veya rotasyonla yakılmış refresh token 401 verir. Üçüncü seçenek doğru bir bilgi ama 401'in nedeni değil.

  - id: explain-refresh-rotation
    type: open
    prompt: Refresh token rotasyonu nedir ve çalınmış bir refresh token'a karşı nasıl koruma sağlar?
    answer: Her refresh kullanıldığında yeni bir refresh token verilir ve eskisi geçersiz olur. Çalınan token ikinci kez kullanılırsa sunucu tekrar kullanımı fark edip oturum zincirini iptal edebilir.
    explanation: Önemli nokta, tek kullanımlık olması ve tekrar kullanımın bir saldırı sinyali sayılmasıdır.
```

Validate with `edo validate <slug>`; it reports the exact path of any schema error (for example `questions.1.answer`).
