// Extracts the pure logic core from index.html and tests it.
// Run: node tests/run-tests.js
const fs = require("fs");
const path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const core = html.split("// CORE-START")[1].split("// CORE-END")[0];
const api = new Function(core + `
return {wordTokens,estimateTokens,trimTips,contextFit,fmtNum,fmtMoney,costPerRequest,
planCosts,compareModels,maxRequestsForBudget,chunkPlan,csvEscape,planCsv,makeQuiz,QUIZ_FACTS};`)();

let pass = 0, fail = 0;
function eq(actual, expected, name) {
  const a = String(actual), e = String(expected);
  if (a === e) { pass++; } else { fail++; console.log("FAIL:", name, "\n  got:", a, "\n  want:", e); }
}
function near(actual, expected, eps, name) {
  if (Math.abs(actual - expected) <= eps) { pass++; }
  else { fail++; console.log("FAIL:", name, "\n  got:", actual, "\n  want ~", expected); }
}
function ok(cond, name) { eq(!!cond, true, name); }

// --- estimator: known tokenizer behaviour ---
eq(api.estimateTokens("").tokens, 0, "empty = 0");
eq(api.estimateTokens("Hello world").tokens, 2, "Hello world = 2 tokens");
eq(api.estimateTokens("Hello, world!").tokens, 4, "Hello, world! = 4");
eq(api.estimateTokens("The quick brown fox jumps over the lazy dog").tokens, 9, "pangram = 9 words = 9 tokens");
eq(api.estimateTokens("tokenization").tokens, 3, "tokenization ~3");
eq(api.estimateTokens("1234567890").tokens, 4, "10 digits grouped by 3 -> 4");
eq(api.estimateTokens("42").tokens, 1, "42 = 1");
eq(api.wordTokens("getUserName"), 3, "camelCase splits into 3");
ok(api.wordTokens("HELLO") > api.wordTokens("hello"), "ALL-CAPS costs more than lowercase");
const en = api.estimateTokens("The quick brown fox jumps over the lazy dog. ".repeat(20));
ok(en.charsPerToken > 3.5 && en.charsPerToken < 5.5, "English chars/token in sane band: " + en.charsPerToken.toFixed(2));
ok(en.low < en.tokens && en.high > en.tokens, "range brackets the estimate");
eq(en.words, 180, "word count 9x20");
// non-English scripts cost more per character than English
const dari = api.estimateTokens("سلام دنیا این یک متن آزمایشی است");
ok(dari.tokens > 0 && dari.breakdown.otherScript > 0, "Dari text counted as other-script");
ok(dari.charsPerToken < en.charsPerToken, "Dari chars/token lower than English (costs more)");
const cjk = api.estimateTokens("你好世界");
eq(cjk.tokens, 4, "4 CJK chars ~4 tokens");
const emoji = api.estimateTokens("I love it 😀😀");
ok(emoji.breakdown.emoji >= 2, "emoji counted");
eq(api.estimateTokens("a").tokens, 1, "single char = 1");
ok(api.estimateTokens("   \n\n  ").tokens >= 1, "whitespace-only still >0");
const code = api.estimateTokens("function add(a, b) { return a + b; }");
eq(code.breakdown.symbols, 7, "code symbols counted: ( , ) { + ; }");
ok(code.charsPerToken < en.charsPerToken, "code denser than prose");
// estimator is monotonic: more text never fewer tokens
let mono = true, prev = 0;
for (let n = 1; n <= 30; n++) {
  const t = api.estimateTokens("word ".repeat(n)).tokens;
  if (t < prev) mono = false;
  prev = t;
}
ok(mono, "monotonic in text length");

// --- trim tips ---
eq(api.trimTips("").length, 0, "no tips for empty");
ok(api.trimTips("a\n\n\n\n\nb").some(t => t.kind === "blank-lines"), "blank-line tip fires");
ok(api.trimTips("hello world this is a long line here\nhello world this is a long line here")
  .some(t => t.kind === "duplicate-lines"), "duplicate-line tip fires");
eq(api.trimTips("Clean short text.").length, 0, "clean text: no tips");

// --- context fit ---
const fit1 = api.contextFit({ context: 128000, system: 500, history: 4000, prompt: 2000, reserve: 1000 });
eq(fit1.used, 7500, "used sums parts");
eq(fit1.remaining, 120500, "remaining");
ok(fit1.fits && fit1.level === "good", "comfortable fit");
eq(fit1.maxPrompt, 122500, "max prompt");
const fit2 = api.contextFit({ context: 8192, system: 500, history: 6000, prompt: 2000, reserve: 1000 });
ok(!fit2.fits && fit2.level === "bad" && fit2.remaining === -1308, "overflow detected exactly");
const fit3 = api.contextFit({ context: 10000, system: 0, history: 0, prompt: 8500, reserve: 1000 });
eq(fit3.level, "warn", "95% is warn");
near(fit3.pct, 95, 0.001, "pct exact");
eq(api.contextFit({ context: 0, system: 0, history: 0, prompt: 0, reserve: 0 }).fits, true, "zero window, zero use fits");

// --- money formatting: tiny costs never $0.00 ---
eq(api.fmtMoney(0), "$0.00", "zero");
eq(api.fmtMoney(3), "$3.00", "whole dollars");
eq(api.fmtMoney(0.0042), "$0.0042", "small keeps digits");
ok(api.fmtMoney(0.000001) !== "$0.00", "micro cost not rounded to zero: " + api.fmtMoney(0.000001));
eq(api.fmtMoney(1234.56), "$1,235", "thousands grouped, no cents");
eq(api.fmtNum(122500), "122,500", "fmtNum groups");

// --- cost maths: textbook values ---
const c1 = api.costPerRequest({ inputTokens: 1000000, outputTokens: 0, inputPricePerM: 3, outputPricePerM: 15 });
near(c1.total, 3, 1e-9, "1M input at $3/M = $3");
const c2 = api.costPerRequest({ inputTokens: 2000, outputTokens: 500, inputPricePerM: 3, outputPricePerM: 15 });
near(c2.inputCost, 0.006, 1e-9, "2000 in at $3/M = $0.006");
near(c2.outputCost, 0.0075, 1e-9, "500 out at $15/M = $0.0075");
near(c2.total, 0.0135, 1e-9, "total per request");
const c3 = api.costPerRequest({ inputTokens: 10000, outputTokens: 0, inputPricePerM: 10, outputPricePerM: 0, cacheSharePct: 100, cacheDiscountPct: 90 });
near(c3.total, 0.01, 1e-9, "fully cached at 90% off: $0.10 -> $0.01");
const c4 = api.costPerRequest({ inputTokens: 10000, outputTokens: 0, inputPricePerM: 10, outputPricePerM: 0, cacheSharePct: 50, cacheDiscountPct: 50 });
near(c4.total, 0.075, 1e-9, "half cached half price: $0.075");
eq(api.costPerRequest({ inputTokens: -5, outputTokens: -1, inputPricePerM: -3, outputPricePerM: 0 }).total, 0, "negatives clamped to 0");

const usage = { inputTokens: 2000, outputTokens: 500, requestsPerDay: 1000, cacheSharePct: 0, cacheDiscountPct: 50 };
const p1 = api.planCosts({ name: "Large", inputPricePerM: 3, outputPricePerM: 15 }, usage);
near(p1.perDay, 13.5, 1e-9, "$0.0135 x 1000/day = $13.50/day");
near(p1.perMonth, 405, 1e-9, "month = 30 days");
near(p1.perYear, 4927.5, 1e-9, "year = 365 days");
eq(p1.tokensPerMonth, 75000000, "75M tokens/month");

const cmp = api.compareModels([
  { name: "Large", inputPricePerM: 3, outputPricePerM: 15 },
  { name: "Small", inputPricePerM: 0.5, outputPricePerM: 1.5 }
], usage);
eq(cmp.cheapest.name, "Small", "cheapest found");
near(cmp.cheapest.perMonth, 52.5, 1e-9, "small model month $52.50");
near(cmp.savingPerMonth, 352.5, 1e-9, "saving $352.50/month");
near(cmp.ratio, 405 / 52.5, 1e-9, "ratio exact");
ok(cmp.rows.find(r => r.name === "Small").isCheapest, "cheapest flagged");
ok(!cmp.rows.find(r => r.name === "Large").isCheapest, "priciest not flagged");
const cmp1 = api.compareModels([{ name: "Only", inputPricePerM: 1, outputPricePerM: 1 }], usage);
eq(cmp1.savingPerMonth, 0, "single model: no saving claim");

// --- budget solver ---
const b1 = api.maxRequestsForBudget(52.5, 0.00175);
eq(b1.perMonth, 30000, "$52.50 at $0.00175 = 30,000 requests");
eq(b1.perDay, 1000, "1,000/day");
eq(api.maxRequestsForBudget(50, 0).perMonth, 0, "free model: no divide-by-zero claim");
eq(api.maxRequestsForBudget(0, 0.01).perDay, 0, "zero budget = zero requests");

// --- chunk planner ---
const ch1 = api.chunkPlan({ docTokens: 100000, chunkSize: 800, overlap: 100, pricePerM: 0.10 });
eq(ch1.chunks, 143, "100k doc, 800 chunks, 100 overlap -> 143 chunks");
eq(ch1.processedTokens, 100000 + 142 * 100, "overlap tokens paid again");
near(ch1.cost, 114200 / 1e6 * 0.10, 1e-9, "chunk processing cost");
ok(ch1.overheadPct > 14 && ch1.overheadPct < 14.5, "overhead ~14.2%");
eq(api.chunkPlan({ docTokens: 500, chunkSize: 800, overlap: 100, pricePerM: 1 }).chunks, 1, "small doc = 1 chunk");
eq(api.chunkPlan({ docTokens: 0, chunkSize: 800, overlap: 100, pricePerM: 1 }).chunks, 0, "empty doc = 0 chunks");
const chBad = api.chunkPlan({ docTokens: 5000, chunkSize: 800, overlap: 800, pricePerM: 1 });
eq(chBad.valid, false, "overlap >= chunk size flagged invalid");
ok(chBad.chunks > 0 && isFinite(chBad.chunks), "invalid overlap still terminates with finite plan");
eq(api.chunkPlan({ docTokens: 1600, chunkSize: 800, overlap: 0, pricePerM: 0 }).chunks, 2, "no overlap: exact division");

// --- CSV ---
eq(api.csvEscape('a"b'), '"a""b"', "csv quote escaping");
eq(api.csvEscape("plain"), "plain", "csv plain untouched");
const csv = api.planCsv(cmp.rows, usage);
ok(csv.startsWith("model,input_tokens_per_request"), "csv header");
ok(csv.includes("Small,2000,500,1000,0.001750"), "csv row values exact");
eq(csv.trim().split("\n").length, 3, "csv header + 2 rows");

// --- quiz ---
eq(api.QUIZ_FACTS.length, 5, "5 quiz facts");
for (let seed = 1; seed <= 50; seed++) {
  const q = api.makeQuiz(seed);
  if (q.length !== 5 || new Set(q.map(x => x.q)).size !== 5) { fail++; console.log("FAIL: quiz seed", seed); }
  else pass++;
  for (const item of q) if (!(item.answer >= 0 && item.answer < item.options.length)) { fail++; console.log("FAIL: quiz answer range"); }
}
ok(true, "quiz answer indices in range (50 seeds)");

console.log(`\n${pass}/${pass + fail} tests passed`);
process.exit(fail ? 1 : 0);
