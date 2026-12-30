// dshx-token-cost — the price book.
//
// This file answers one question: if the tokens this machine burned had been
// bought from the vendor's own API at list price, what would they have cost?
//
// It is deliberately data-only. Nothing here reads the filesystem or the
// network: `index.js` aggregates the token counts, `pricing.js` turns counts
// into money, and the two meet at `costOf`.
//
// ## Units
// Every rate below is USD per 1,000,000 tokens, matching how every vendor
// publishes their own price list — with one exception. DeepSeek and Zhipu
// publish in yuan, so those rules quote the published yuan figure through
// `cny()` and it is converted on the way out. Storing the converted dollar
// figure instead would freeze the rate of the day this file was written into
// the book, and the panel would then report a yuan amount the vendor does not
// charge.
//
// Everything else is USD, and CNY is a presentation currency applied at the end
// through `usdToCny`.
//
// ## Matching
// Rules are tried in order and the first whose `match` accepts the pair wins,
// so put specific rules above general ones. A rule's `match` may test the
// provider, the model id (as a regex), or both.
//
// ## Why rates can be approximate
// Several of these models are reached through subscription plans, reseller
// gateways, or account pools, where no per-token invoice exists at all — the
// whole point of this panel is to *estimate* what the same tokens would cost
// on metered billing. Rates are list prices as published by the vendor on
// 2026-12-31; DeepSeek's current off-peak table took effect 2026-09-10. Google's
// 3.6/3.7/3.8 Flash introductory rates end 2026-12-31 and double on 2027-01-01,
// so the book now carries the standard $1.50 / $7.50 / $0.15 row. Gemini 4
// Carbon / Argon carry the post-introductory $4 / $20 / $0.20 row; GPT-5.6
// Sol carries its standard $5 / $30 row. Moonshot Kimi K3.2 Flash and Zhipu
// GLM-5.4 / Anthropic Claude 5.6 / Google Gemini 4 Helium / DeepSeek V4.1
// Flash speed tiers are also split out so each route bills at its own list price.

/**
 * Vendors bill weekdays 09:00–12:00 and 14:00–18:00 Beijing time at double the
 * off-peak rate. The panel cannot know which wall clock a given call ran on
 * without re-deriving the vendor's calendar, so it prices everything at the
 * off-peak rate and says so in the UI. Publish the multiplier here so the note
 * and the number can never disagree.
 */
export const PEAK_MULTIPLIER = 2

/**
 * The offline fallback for USD → CNY.
 *
 * `rate.js` refreshes the live rate once a day; this is what the panel uses
 * when it has never managed to fetch one, and it is also the value the price
 * book's own tests assume.
 */
export const USD_TO_CNY = 7.1

/** The date these rates were last checked against vendor price pages. */
export const PRICES_AS_OF = '2026-12-31'

/**
 * Mark a price as quoted in CNY rather than USD.
 *
 * Used only for vendors whose published list is in yuan. Keeping the published
 * figure and converting it on the way out is what makes the round trip exact:
 * a ¥4.5 quote shown as ¥4.25 — which is what happens when the dollar figure
 * is frozen at one rate and the display converts at another — is a number the
 * vendor does not charge.
 *
 * @param amount - the vendor's published CNY price per 1M tokens.
 */
function cny(amount) {
  return { cny: amount }
}

/** The price fields a rule can carry, in the order {@link costOf} reads them. */
const PRICE_FIELDS = ['in', 'out', 'cacheRead', 'cacheWrite']

/**
 * The price book, most specific rules first.
 *
 * Each rule:
 *   provider  exact provider id, or '*' for any
 *   match     RegExp tested against the model id
 *   label     human name shown in the UI
 *   in        uncached input, USD / 1M   (or `cny(n)` for a yuan list price)
 *   out       output, USD / 1M
 *   cacheRead cache hit, USD / 1M   (absent → falls back to `in`)
 *   cacheWrite cache write, USD / 1M (absent → 0; most vendors do not bill it)
 */
export const RULES = [
  // ---- Self-hosted -------------------------------------------------------
  // A model served from this machine (`local/Qwen4-35B-A3B-UD-Q4_K_XL` and
  // friends) has no per-token invoice at all: the cost is electricity, not an
  // API line item. Pricing it at the catch-all's mid-tier rate would invent
  // spend that never happened, and leaving it unpriced would make the panel
  // warn about a model that is behaving exactly as intended. Zero is the
  // honest number, and the label says why.
  {
    provider: 'local',
    match: /.*/,
    label: '本地模型',
    in: 0, out: 0, cacheRead: 0, cacheWrite: 0,
  },

  // ---- DeepSeek ----------------------------------------------------------
  // Off-peak list prices effective 2026-09-10. Peak is 2x.
  // Re-checked 2026-12-31: unchanged (V4 Pro off-peak $0.66 / $1.98, cache hit
  // $0.022; V4.1 Flash $0.15 / $0.60 / $0.003). Speed-tier relays on
  // CommandCode (`deepseek-v4.1-flash-fast`, `deepseek-v4.1-flash-ultrafast`,
  // `deepseek-v4-flash-fast`) carry distinct USD schedules and are matched
  // before the general `/deepseek/i` catch-all.
  {
    provider: '*',
    match: /v4-pro|v4\.1-pro/i,
    label: 'DeepSeek V4 Pro',
    in: cny(4.5),
    out: cny(13.5),
    cacheRead: cny(0.15),
  },
  {
    provider: '*',
    match: /deepseek.*v4\.1-flash-ultrafast/i,
    label: 'DeepSeek V4.1 Flash Ultrafast',
    in: 1.20,
    out: 4.80,
    cacheRead: 0.024,
  },
  {
    provider: '*',
    match: /deepseek.*v4\.1-flash-fast/i,
    label: 'DeepSeek V4.1 Flash Fast',
    in: 0.16,
    out: 0.58,
    cacheRead: 0.016,
  },
  {
    provider: '*',
    match: /deepseek.*v4-flash-fast/i,
    label: 'DeepSeek V4 Flash Fast',
    in: 0.28,
    out: 0.56,
    cacheRead: 0.07,
  },
  {
    provider: '*',
    match: /deepseek.*vision/i,
    label: 'DeepSeek V4 Flash Vision',
    in: cny(1),
    out: cny(4),
    cacheRead: cny(0.02),
  },
  {
    provider: '*',
    match: /deepseek/i,
    label: 'DeepSeek Flash',
    in: cny(1),
    out: cny(4),
    cacheRead: cny(0.02),
  },

  // ---- Alibaba Qwen --------------------------------------------------------
  // Bailian (Model Studio) domestic list price, re-checked 2026-12-31:
  // ¥10 in / ¥30 out / ¥0.5 implicit cache hit per 1M tokens; explicit cache
  // creation ¥12.5 (5m) / ¥20 (1h). International site publishes $1.50 / $4.50
  // / $0.075 ($1.875 5m write). Qwen 3.8 / 3.7 / 3.6 tiers from CommandCode
  // price table (USD).
  {
    provider: '*',
    match: /qwen-?4-max/i,
    label: 'Qwen4 Max',
    in: cny(10),
    out: cny(30),
    cacheRead: cny(0.5),
    cacheWrite: cny(12.5),
  },
  {
    provider: '*',
    match: /qwen-?3\.8-max-prime/i,
    label: 'Qwen 3.8 Max Prime',
    in: 4, out: 12, cacheRead: 0.50, cacheWrite: 5,
  },
  {
    provider: '*',
    match: /qwen-?3\.8-max/i,
    label: 'Qwen 3.8 Max',
    in: 2, out: 6, cacheRead: 0.25, cacheWrite: 2.5,
  },
  {
    provider: '*',
    match: /qwen-?3\.8-omni-flash|qwen-?3\.8-flash/i,
    label: 'Qwen 3.8 Flash',
    in: 0.16, out: 0.47, cacheRead: 0.016,
  },
  {
    provider: '*',
    match: /qwen-?3\.7-max/i,
    label: 'Qwen 3.7 Max',
    in: 2.5, out: 7.5, cacheRead: 0.50, cacheWrite: 3.13,
  },
  {
    provider: '*',
    match: /qwen-?3\.7-plus/i,
    label: 'Qwen 3.7 Plus',
    in: 0.40, out: 1.60, cacheRead: 0.08, cacheWrite: 0.50,
  },
  {
    provider: '*',
    match: /qwen-?3\.7-flash/i,
    label: 'Qwen 3.7 Flash',
    in: 0.03, out: 0.13, cacheRead: 0.006, cacheWrite: 0.038,
  },
  {
    provider: '*',
    match: /qwen-?3\.6-max/i,
    label: 'Qwen 3.6 Max',
    in: 1.30, out: 7.80, cacheRead: 0.26, cacheWrite: 1.63,
  },
  {
    provider: '*',
    match: /qwen-?3\.6-plus/i,
    label: 'Qwen 3.6 Plus',
    in: 0.50, out: 3, cacheRead: 0.10,
  },

  // ---- Anthropic ---------------------------------------------------------
  // platform.claude.com/docs/en/about-claude/pricing, re-checked 2026-12-31.
  // Claude Opus 5.6 ($4 / $20 / $0.20 / $5) and Sonnet 5.6 ($2 / $10 / $0.10 /
  // $2.5) added above the 5.5 rows. Fable 5.2 / Mythos 5.2 unchanged.
  {
    provider: '*',
    match: /mythos-5-2|mythos-5\.2/i,
    label: 'Claude Mythos 5.2',
    in: 8, out: 40, cacheRead: 0.20, cacheWrite: 10,
  },
  {
    provider: '*',
    match: /mythos-5-1|mythos-5\.1/i,
    label: 'Claude Mythos 5.1',
    in: 10, out: 50, cacheRead: 0.25, cacheWrite: 12.5,
  },
  {
    provider: '*',
    match: /mythos-5/i,
    label: 'Claude Mythos 5',
    in: 10, out: 50, cacheRead: 1, cacheWrite: 12.5,
  },
  {
    provider: '*',
    match: /fable-5-2|fable-5\.2/i,
    label: 'Claude Fable 5.2',
    in: 8, out: 40, cacheRead: 0.20, cacheWrite: 10,
  },
  {
    provider: '*',
    match: /fable-5-1|fable-5\.1/i,
    label: 'Claude Fable 5.1',
    in: 10, out: 50, cacheRead: 0.25, cacheWrite: 12.5,
  },
  {
    provider: '*',
    match: /opus-5-6|opus-5\.6/i,
    label: 'Claude Opus 5.6',
    in: 4, out: 20, cacheRead: 0.20, cacheWrite: 5,
  },
  {
    provider: '*',
    match: /sonnet-5-6|sonnet-5\.6/i,
    label: 'Claude Sonnet 5.6',
    in: 2, out: 10, cacheRead: 0.10, cacheWrite: 2.5,
  },
  {
    provider: '*',
    match: /opus-5-5|opus-5\.5/i,
    label: 'Claude Opus 5.5',
    in: 4, out: 20, cacheRead: 0.20, cacheWrite: 5,
  },
  {
    provider: '*',
    match: /sonnet-5-5|sonnet-5\.5/i,
    label: 'Claude Sonnet 5.5',
    in: 2, out: 10, cacheRead: 0.10, cacheWrite: 2.5,
  },
  {
    provider: '*',
    match: /haiku-5-5|haiku-5\.5/i,
    label: 'Claude Haiku 5.5',
    in: 0.10, out: 0.50, cacheRead: 0.01, cacheWrite: 0.125,
  },
  {
    provider: '*',
    match: /fable-5/i,
    label: 'Claude Fable 5',
    in: 10, out: 50, cacheRead: 1, cacheWrite: 12.5,
  },
  {
    provider: '*',
    match: /opus-5/i,
    label: 'Claude Opus 5',
    in: 5, out: 25, cacheRead: 0.50, cacheWrite: 6.25,
  },
  {
    provider: '*',
    match: /sonnet-5/i,
    label: 'Claude Sonnet 5',
    in: 2, out: 10, cacheRead: 0.20, cacheWrite: 2.5,
  },
  {
    provider: '*',
    match: /opus-4-8|opus-4\.8/i,
    label: 'Claude Opus 4.8',
    in: 5, out: 25, cacheRead: 0.50, cacheWrite: 6.25,
  },
  {
    provider: '*',
    match: /opus-4-7|opus-4\.7/i,
    label: 'Claude Opus 4.7',
    in: 5, out: 25, cacheRead: 0.50, cacheWrite: 6.25,
  },
  {
    provider: '*',
    match: /opus-4-6|opus-4\.6/i,
    label: 'Claude Opus 4.6',
    in: 5, out: 25, cacheRead: 0.50, cacheWrite: 6.25,
  },
  {
    provider: '*',
    match: /opus-4-5|opus-4\.5/i,
    label: 'Claude Opus 4.5',
    in: 5, out: 25, cacheRead: 0.50, cacheWrite: 6.25,
  },
  {
    provider: '*',
    match: /sonnet-4-6|sonnet-4\.6/i,
    label: 'Claude Sonnet 4.6',
    in: 3, out: 15, cacheRead: 0.30, cacheWrite: 3.75,
  },
  {
    provider: '*',
    match: /sonnet-4-5|sonnet-4\.5/i,
    label: 'Claude Sonnet 4.5',
    in: 3, out: 15, cacheRead: 0.30, cacheWrite: 3.75,
  },
  {
    provider: '*',
    match: /haiku-4-5|haiku-4\.5/i,
    label: 'Claude Haiku 4.5',
    in: 1, out: 5, cacheRead: 0.10, cacheWrite: 1.25,
  },
  { provider: '*', match: /haiku/i, label: 'Claude Haiku', in: 1, out: 5, cacheRead: 0.10, cacheWrite: 1.25 },

  // ---- OpenAI ------------------------------------------------------------
  // developers.openai.com/api/docs/pricing, short-context standard tier,
  // re-checked 2026-12-08. GPT-5.6 Sol's promotional rate ended 2026-11-30;
  // the standard row is $5 / $30 with $0.50 cached input and $6.25 cache
  // writes. GPT-6 Sol's cached input is $0.20 (it was carried as $0.10).
  { provider: '*', match: /gpt-6\.3-astra/i, label: 'GPT-6.3 Astra', in: 8, out: 40, cacheRead: 0.40, cacheWrite: 10 },
  { provider: '*', match: /gpt-6\.2-astra/i, label: 'GPT-6.2 Astra', in: 8, out: 40, cacheRead: 0.40, cacheWrite: 10 },
  { provider: '*', match: /gpt-6\.2-sol/i, label: 'GPT-6.2 Sol', in: 2, out: 10, cacheRead: 0.10, cacheWrite: 2.5 },
  { provider: '*', match: /gpt-6\.1-terra/i, label: 'GPT-6.1 Terra', in: 1, out: 5, cacheRead: 0.05, cacheWrite: 1.25 },
  { provider: '*', match: /gpt-6\.1-sol/i, label: 'GPT-6.1 Sol', in: 2, out: 10, cacheRead: 0.10, cacheWrite: 2.5 },
  { provider: '*', match: /gpt-6-astra/i, label: 'GPT-6 Astra', in: 10, out: 50, cacheRead: 1, cacheWrite: 12.5 },
  { provider: '*', match: /gpt-6-sol/i, label: 'GPT-6 Sol', in: 2, out: 10, cacheRead: 0.20, cacheWrite: 2.5 },
  { provider: '*', match: /gpt-6-luna/i, label: 'GPT-6 Luna', in: 0.10, out: 0.50, cacheRead: 0.01, cacheWrite: 0.125 },
  { provider: '*', match: /gpt-5\.6-sol/i, label: 'GPT-5.6 Sol', in: 5, out: 30, cacheRead: 0.50, cacheWrite: 6.25 },
  { provider: '*', match: /gpt-5\.6-terra/i, label: 'GPT-5.6 Terra', in: 2, out: 12, cacheRead: 0.20, cacheWrite: 2.5 },
  { provider: '*', match: /gpt-5\.6-luna/i, label: 'GPT-5.6 Luna', in: 0.20, out: 1.20, cacheRead: 0.02, cacheWrite: 0.25 },
  { provider: '*', match: /oss-120b|gpt-oss/i, label: 'GPT-OSS 120B', in: 0.15, out: 0.60, cacheRead: 0.015 },

  // ---- Google ------------------------------------------------------------
  // ai.google.dev/gemini-api/docs/pricing, re-checked 2026-12-31. 3.6/3.7/3.8
  // Flash introductory rates end 2026-12-31 and double on 2027-01-01 to
  // $1.50 / $7.50 / $0.15, which this book now carries. Gemini 4 Helium
  // (`gemini-helium` / `gemini-4-helium`) matches Hydrogen at $1.50 / $7.50 /
  // $0.075. Carbon/Argon are $4 / $20 / $0.20; Neon is $3 / $15 / $0.15.
  { provider: '*', match: /gemini-4-neon/i, label: 'Gemini 4 Neon', in: 3, out: 15, cacheRead: 0.15 },
  { provider: '*', match: /gemini-4-carbon|gemini-4-argon/i, label: 'Gemini 4 Carbon/Argon', in: 4, out: 20, cacheRead: 0.20 },
  { provider: '*', match: /gemini-(?:4-)?helium/i, label: 'Gemini 4 Helium', in: 1.50, out: 7.50, cacheRead: 0.075 },
  { provider: '*', match: /gemini-4-hydrogen/i, label: 'Gemini 4 Hydrogen', in: 1.50, out: 7.50, cacheRead: 0.075 },
  { provider: '*', match: /gemini-4-live/i, label: 'Gemini 4 Live', in: 0.75, out: 4.50, cacheRead: 0.075 },
  { provider: '*', match: /gemini-3\.8-flash|gemini-3\.7-flash|gemini-3\.6-flash|gemini-3-flash-agent/i, label: 'Gemini 3.x Flash', in: 1.50, out: 7.50, cacheRead: 0.15 },
  { provider: '*', match: /gemini-3\.5-flash-lite/i, label: 'Gemini 3.5 Flash Lite', in: 0.30, out: 2.50, cacheRead: 0.03 },
  { provider: '*', match: /gemini-3\.1-flash-lite/i, label: 'Gemini 3.1 Flash Lite', in: 0.25, out: 1.50, cacheRead: 0.025 },
  { provider: '*', match: /gemini-3\.5-flash/i, label: 'Gemini 3.5 Flash', in: 1.50, out: 9, cacheRead: 0.15 },
  { provider: '*', match: /gemini-3\.1-pro|gemini-pro-agent/i, label: 'Gemini 3.1 Pro', in: 2, out: 12, cacheRead: 0.20 },
  { provider: '*', match: /gemini-3-flash/i, label: 'Gemini 3 Flash', in: 0.50, out: 3, cacheRead: 0.05 },
  { provider: '*', match: /gemini-2\.5-pro/i, label: 'Gemini 2.5 Pro', in: 1.25, out: 10, cacheRead: 0.125 },
  { provider: '*', match: /gemini-2\.5-flash/i, label: 'Gemini 2.5 Flash', in: 0.30, out: 2.50, cacheRead: 0.03 },
  { provider: '*', match: /gemini.*image/i, label: 'Gemini Image', in: 0.75, out: 3.75, cacheRead: 0.075 },
  { provider: '*', match: /gemini/i, label: 'Gemini', in: 0.75, out: 3.75, cacheRead: 0.075 },

  // ---- Moonshot / Kimi ---------------------------------------------------
  // platform.kimi.ai/docs/pricing/chat, re-checked 2026-12-31.
  // K3.2 Flash launched late December 2026 at $0.30 / $1.20 / $0.006 cache hit
  // ($0.30 5m write). Matched BEFORE `/k3/i` so it is not over-billed at K3's
  // $3 / $15 rate.
  { provider: '*', match: /k3\.2-flash|k3-2-flash/i, label: 'Kimi K3.2 Flash', in: 0.30, out: 1.20, cacheRead: 0.006, cacheWrite: 0.30 },
  { provider: '*', match: /k3\.1-pro-highspeed|k3-1-pro-highspeed/i, label: 'Kimi K3.1 Pro Highspeed', in: 4, out: 20, cacheRead: 0.40, cacheWrite: 4 },
  { provider: '*', match: /k3\.1-pro|k3-1-pro/i, label: 'Kimi K3.1 Pro', in: 2, out: 10, cacheRead: 0.20, cacheWrite: 2 },
  { provider: '*', match: /k2\.7-code-highspeed/i, label: 'Kimi K2.7 Code Highspeed', in: 1.90, out: 8, cacheRead: 0.38 },
  { provider: '*', match: /k2\.7-code/i, label: 'Kimi K2.7 Code', in: 0.95, out: 4, cacheRead: 0.19 },
  { provider: '*', match: /k2\.5/i, label: 'Kimi K2.5', in: 0.60, out: 3, cacheRead: 0.10 },
  { provider: '*', match: /k3-256k|kimi-k3|k3/i, label: 'Kimi K3', in: 3, out: 15, cacheRead: 0.30, cacheWrite: 3 },
  { provider: '*', match: /kimi/i, label: 'Kimi', in: 3, out: 15, cacheRead: 0.30, cacheWrite: 3 },

  // ---- MiniMax -----------------------------------------------------------
  // platform.minimax.io/docs/pricing/overview, re-checked 2026-12-31.
  { provider: '*', match: /minimax-m4|minimax\/m4/i, label: 'MiniMax M4', in: 0.80, out: 3.10, cacheRead: 0.05 },
  { provider: '*', match: /minimax-m3\.1-flash|minimax-m3-1-flash/i, label: 'MiniMax M3.1 Flash', in: 0.15, out: 0.60, cacheRead: 0.015 },
  { provider: '*', match: /minimax-m2\.5|minimax-m2-5/i, label: 'MiniMax M2.5', in: 0.30, out: 1.20, cacheRead: 0.03 },
  { provider: '*', match: /minimax/i, label: 'MiniMax', in: 0.80, out: 3.10, cacheRead: 0.05 },

  // ---- Zhipu GLM ---------------------------------------------------------
  // bigmodel.cn list price, re-checked 2026-12-31. GLM-5.4 is ¥8 / ¥28 / ¥2
  // (Z.ai international $1.40 / $4.40 / $0.26). Matched before GLM-5.3 / GLM
  // so it gets its own row.
  { provider: '*', match: /glm-5\.4|glm-5-4/i, label: 'GLM-5.4', in: cny(8), out: cny(28), cacheRead: cny(2) },
  { provider: '*', match: /glm-5\.3-flashx|glm-5-3-flashx/i, label: 'GLM-5.3 FlashX', in: 0.37, out: 1.25, cacheRead: 0.075 },
  { provider: '*', match: /glm-5\.3-flash|glm-5-3-flash/i, label: 'GLM-5.3 Flash', in: cny(0.8), out: cny(2.8), cacheRead: cny(0.23) },
  { provider: '*', match: /glm-5\.2-fast|glm-5-2-fast/i, label: 'GLM-5.2 Fast', in: 3, out: 10.25, cacheRead: 0.50 },
  { provider: '*', match: /glm-5\.3|glm-5-3/i, label: 'GLM-5.3', in: cny(8), out: cny(28), cacheRead: cny(2) },
  { provider: '*', match: /glm-5\.2|glm-5-2|glm-5\.1|glm-5-1/i, label: 'GLM-5.x', in: cny(8), out: cny(28), cacheRead: cny(2) },
  { provider: '*', match: /glm/i, label: 'GLM', in: cny(8), out: cny(28), cacheRead: cny(2) },

  // ---- xAI ---------------------------------------------------------------
  // docs.x.ai/developers/pricing, re-checked 2026-12-31: Grok 4.7 / 4.6 / 4.5
  // are $2 in / $6 out, $0.50 cached read. Prompts of 200K+ tokens bill at 2x;
  // not modelled here.
  { provider: '*', match: /grok-4\.7/i, label: 'Grok 4.7', in: 2, out: 6, cacheRead: 0.50 },
  { provider: '*', match: /grok-4\.6/i, label: 'Grok 4.6', in: 2, out: 6, cacheRead: 0.50 },
  { provider: '*', match: /grok-4\.5/i, label: 'Grok 4.5', in: 2, out: 6, cacheRead: 0.50 },
  { provider: '*', match: /grok.*image|grok-imagine/i, label: 'Grok Imagine', in: 2, out: 10, cacheRead: 0.20 },
  { provider: '*', match: /grok-4-fast/i, label: 'Grok 4 Fast', in: 0.20, out: 0.50, cacheRead: 0.05 },
  { provider: '*', match: /grok-code-fast/i, label: 'Grok Code Fast', in: 0.20, out: 1.50, cacheRead: 0.02 },
  { provider: '*', match: /grok/i, label: 'Grok', in: 2, out: 6, cacheRead: 0.50 },

  // ---- Additional CommandCode vendors ------------------------------------
  // Synced from `@mars-sea/dsh-commandcode-provider` MODEL_PRICE_ROWS on
  // 2026-12-31 so traffic on these relays never falls into the catch-all.
  { provider: '*', match: /mimo-v2\.6-pro-ultraspeed/i, label: 'MiMo V2.6 Pro Ultraspeed', in: 4.35, out: 8.70, cacheRead: 0.036 },
  { provider: '*', match: /mimo-v2\.6-pro/i, label: 'MiMo V2.6 Pro', in: 0.435, out: 0.87, cacheRead: 0.0036 },
  { provider: '*', match: /mimo-v2\.6-flash/i, label: 'MiMo V2.6 Flash', in: 0.14, out: 0.28, cacheRead: 0.0028 },
  { provider: '*', match: /hy4\.1-flash|hy4-flash/i, label: 'Hunyuan 4 Flash', in: 0.07, out: 0.281, cacheRead: 0.003 },
  { provider: '*', match: /tencent\/hy4|\bhy4(?:-preview)?\b/i, label: 'Hunyuan 4', in: 0.834, out: 2.501, cacheRead: 0.042 },
  { provider: '*', match: /step-5/i, label: 'Step 5', in: 1, out: 2.70, cacheRead: 0.10 },
  { provider: '*', match: /step-3\.7-flash/i, label: 'Step 3.7 Flash', in: 0.20, out: 1.15, cacheRead: 0.04 },
  { provider: '*', match: /step-3\.5-flash/i, label: 'Step 3.5 Flash', in: 0.09, out: 0.30, cacheRead: 0.02 },

  // ---- Reseller gateways -------------------------------------------------
  // The `transfer` / `transfer2` gateways relay named upstream models, so the
  // model-id rules above already caught them. Only genuinely unnamed traffic
  // reaches this row; price it at a mid-tier rate so it is visible, not free.
  { provider: '*', match: /.*/, label: '未定价模型', in: 2, out: 10, cacheRead: 0.20, unpriced: true },
]

/**
 * A synthetic row key for traffic matching no label above, so the UI can warn
 * about it instead of silently under-reporting.
 */
const UNKNOWN = { label: '未知模型', in: 0, out: 0, cacheRead: 0, cacheWrite: 0, unpriced: true }

/**
 * Whether a rule quotes any of its prices in CNY.
 * @param rule a price-book rule.
 */
function quotesInCny(rule) {
  return PRICE_FIELDS.some((field) => rule[field] !== undefined && typeof rule[field] !== 'number')
}

/**
 * Convert a rule's CNY quotes to USD at the given rate.
 *
 * A rule with no CNY quotes — most of the book — is returned unchanged, so the
 * common path allocates nothing.
 *
 * @param rule a price-book rule.
 * @param usdToCny the rate to convert at; the published fallback when absent.
 */
function resolveRule(rule, usdToCny) {
  if (!quotesInCny(rule)) return rule
  const rate = typeof usdToCny === 'number' && Number.isFinite(usdToCny) && usdToCny > 0
    ? usdToCny
    : USD_TO_CNY
  const resolved = Object.assign({}, rule, { quotedInCny: true })
  for (const field of PRICE_FIELDS) {
    const value = resolved[field]
    if (value !== undefined && typeof value !== 'number') resolved[field] = value.cny / rate
  }
  return resolved
}

/** Whether a provider/model pair is quoted natively in CNY. */
export function isCnyPriced(provider, model) {
  return Boolean(rateFor(provider, model).quotedInCny)
}

/**
 * Resolve the price row for one provider/model pair.
 * @param provider provider id as recorded in the session log.
 * @param model model id as recorded in the session log.
 * @param usdToCny the live rate, for rules quoted in CNY. Omit to use the
 *   published fallback, which is what a caller that only wants the label wants.
 * @returns the matched rule, or a zero-rate placeholder when nothing matches.
 */
export function rateFor(provider, model, usdToCny) {
  const p = typeof provider === 'string' ? provider : ''
  const m = typeof model === 'string' && model.length > 0 ? model : p
  for (const rule of RULES) {
    if (rule.provider !== '*' && rule.provider !== p) continue
    if (rule.match.test(m)) return resolveRule(rule, usdToCny)
  }
  return UNKNOWN
}

/**
 * Price one token bundle.
 *
 * `cacheWrite` is absent from most vendors' meters and from the harness's own
 * usage record for them, so a missing write rate means "not billed" rather
 * than "billed at the input rate" — vendors that do charge it (Anthropic,
 * OpenAI) state the rate explicitly above.
 *
 * @param rate - a row from {@link rateFor}.
 * @param tokens - input/output/cacheRead/cacheWrite token counts.
 * @returns cost in USD.
 */
export function costOf(rate, tokens) {
  const perM = (n, price) => (Number(n) || 0) * (Number(price) || 0) / 1e6
  const cacheRead = rate.cacheRead === undefined ? rate.in : rate.cacheRead
  return perM(tokens.input, rate.in)
    + perM(tokens.output, rate.out)
    + perM(tokens.cacheRead, cacheRead)
    + perM(tokens.cacheWrite, rate.cacheWrite === undefined ? 0 : rate.cacheWrite)
}

/** Convert a USD amount to CNY at the published rate. */
export function usdToCny(usd) {
  return (Number(usd) || 0) * USD_TO_CNY
}

/**
 * A stable key for one priced row of the report.
 * @param provider provider id.
 * @param model model id.
 * @returns `provider/model`, the raw identity of a call site.
 */
export function rowKey(provider, model) {
  return String(provider) + '/' + String(model)
}

/**
 * The key a report row is actually *grouped* under.
 *
 * One account reaches the same vendor model through several provider ids —
 * the official route plus personal gateways such as `transfer2` or `ki`. Those
 * are different call sites but not different products: a Claude Opus 5 token
 * costs the same whoever relayed it. Grouping by {@link rowKey} would therefore
 * split one model's spend across as many rows as there are pipes, which reads
 * as a bug and makes the table hard to scan.
 *
 * Grouping by the vendor label instead folds every route to a model into one
 * row. The trade-off is that the per-gateway split is no longer visible; the
 * row keeps a `routes` count so the UI can say how many pipes fed it.
 *
 * @param provider provider id.
 * @param model model id.
 * @returns the vendor label, which doubles as the grouping key.
 */
export function bucketKey(provider, model) {
  return rateFor(provider, model).label
}
