# ADIN AI Token & Cost Planner

**Know the bill before you build.**

AI models do not read words — they read **tokens**, and you pay per token.
Most people find out what their AI feature costs only after the first real
invoice. This free, offline tool lets you plan it first, in simple words.

![Preview](screenshot.png)

## The problem

- "How many tokens is my prompt?" — nobody can feel it, and code, numbers and
  non-English scripts all cost more than plain English.
- "Will it fit the context window?" — instructions + history + prompt + the
  answer still to come must all fit at once.
- "What will this cost per month?" — per-request prices look tiny
  ($0.00175!) until you multiply by real traffic.

## What it does

1. **Token estimator** — paste any text (prose, code, Dari, Chinese, emoji).
   Get an estimate with an honest likely range, a breakdown of where the
   tokens go (words / numbers / symbols / spacing / other scripts), and
   concrete trim tips (duplicate lines, blank-line runs, symbol-heavy JSON).
2. **Context-fit checker** — pick a window size (8K–1M or custom), fill in
   instructions, history, prompt and reserved answer room. See the stacked
   bar, the verdict, and the largest prompt that still fits.
3. **Monthly cost planner** — type each model's real price (dollars per
   1 million tokens, input and output separately) and your usage. Compare
   models side by side: per request / day / month / year, cheapest flagged,
   saving versus the priciest, prompt-cache share and discount included.
   Copy a summary or download a CSV.
4. **Budget solver** — the reverse: "I have $50/month" → how many requests a
   day you can afford on the cheapest model.
5. **RAG chunk planner** — document size, chunk size and overlap → chunk
   count, total tokens processed (overlap is paid for again), processing cost.
6. **Tokens in simple words** — five ideas that explain every AI bill, plus a
   quick quiz.

## Honest limits

- The estimator is a heuristic, **not** any provider's real tokenizer. Every
  model cuts text a little differently, which is why the tool shows a range.
  It is calibrated so common cases land right ("Hello world" = 2 tokens,
  the pangram = 9), and it knows non-English scripts cost more per character.
- **No invented prices.** The planner starts empty; you type prices from the
  provider's pricing page. The optional demo numbers are labelled as demo.
  Prices change — confirm before committing money.
- Your text and prices never leave your browser. The plan is saved only in
  your browser's local storage.

## How to use

Open `index.html` in any browser. That is all — one file, works offline,
no account, no build step.

## Tests

The pure logic core inside `index.html` is extracted and tested with Node:

```bash
node tests/run-tests.js
# 127/127 tests passed
```

Coverage includes known tokenizer behaviour, English vs Dari vs CJK density,
context overflow arithmetic, exact cost maths (1M input tokens at $3/M = $3),
cache discounts, cheapest-model comparison, the budget solver, chunk/overlap
maths, CSV escaping, and the quiz over 50 seeds.

## Status

Working and tested as described above. It is a planning tool, not a billing
system, and it has no users or revenue claims — just maths you can check.

## Licence

MIT — see [LICENSE](LICENSE).

Built by ADIN — https://adin-company.netlify.app
