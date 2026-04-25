// Source of truth for all 104 verified AIsa x402 endpoints.
// Catalog: https://github.com/AIsa-team/nanopayment-x402/blob/main/references/endpoint-catalog.md
//
// Used by:
//   - scripts/seed-aisa-catalog.mjs (DB seed)
//   - supabase/functions/aisa-x402-invoke (runtime path → invoke template)
//
// Pricing rule: price_usdc = ceil(upstream_price * 1.10, 6 decimals)
// Category mapping (uses existing agent_category enum):
//   twitter|search|youtube|coingecko|scholar → "data"
//   perplexity                              → "llm"
//   financial                               → "data"
//
// `pathParams` lists `{var}` segments in the path (interpolated from input).
// `query` lists URL-querystring fields the buyer must (or may) supply.
// `body` lists JSON-body fields for POST endpoints.
// `requires` flags endpoints that need OAuth (write actions) — pre-blocked.

export type AisaProvider =
  | "twitter"
  | "tavily"
  | "polymarket"
  | "kalshi"
  | "matching-markets"
  | "financial"
  | "scholar"
  | "perplexity"
  | "youtube"
  | "coingecko";

export type AisaCategory = "data" | "llm";

export interface AisaEndpoint {
  /** Display name shown to buyers. */
  name: string;
  /** Human description used as fallback when the catalog has no rich notes. */
  description: string;
  /** Provider slug. */
  provider: AisaProvider;
  /** QuickSilver category enum. */
  category: AisaCategory;
  /** Path under https://api.aisa.one (begins with /apis/v2/...). */
  path: string;
  /** GET or POST per the catalog. */
  method: "GET" | "POST";
  /** Upstream price (USD per call). */
  upstreamUsd: number;
  /** Conservative latency target shown in the marketplace. */
  latencyMs: number;
  /** {var} segments in the path requiring buyer input. */
  pathParams?: string[];
  /** Querystring fields the buyer can supply (first listed = required if any). */
  query?: Array<{ name: string; required?: boolean; defaultValue?: string }>;
  /** Body fields the buyer can supply (POST only). */
  body?: Array<{ name: string; required?: boolean; defaultValue?: unknown }>;
  /** Skill slug (used for fuzzy ilike matching too). */
  skill: string;
  /** OAuth-required write endpoints — pre-blocked at the invoker. */
  requiresOAuth?: boolean;
}

const T = (n: string) => `twitter.${n}`;
const F = (n: string) => `financial.${n}`;
const C = (n: string) => `coingecko.${n}`;

export const AISA_ENDPOINTS: AisaEndpoint[] = [
  // ─── Twitter (32) ────────────────────────────────────────────────
  { name: "Twitter — Batch Get User Info By UserIds", description: "Look up many Twitter user profiles by numeric user IDs in one call.", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/batch_info_by_ids", method: "GET", upstreamUsd: 0.000440, latencyMs: 800, query: [{ name: "userIds", required: true }], skill: T("user.batch_info_by_ids") },
  { name: "Twitter — Get User Info", description: "Get a Twitter user profile by handle (userName).", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/info", method: "GET", upstreamUsd: 0.000440, latencyMs: 800, query: [{ name: "userName", required: true }], skill: T("user.info") },
  { name: "Twitter — Get User Last Tweets", description: "Fetch the most recent tweets from a Twitter user.", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/last_tweets", method: "GET", upstreamUsd: 0.003600, latencyMs: 1200, query: [{ name: "userName", required: true }], skill: T("user.last_tweets") },
  { name: "Twitter — Get User Followers", description: "Paginated follower list for a Twitter user (by user_id).", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/followers", method: "GET", upstreamUsd: 0.036000, latencyMs: 2200, query: [{ name: "user_id", required: true }], skill: T("user.followers") },
  { name: "Twitter — Get User Followings", description: "Accounts a Twitter user follows (by user_id).", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/followings", method: "GET", upstreamUsd: 0.036000, latencyMs: 2200, query: [{ name: "user_id", required: true }], skill: T("user.followings") },
  { name: "Twitter — Get User Mentions", description: "Recent @mentions of a Twitter user.", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/mentions", method: "GET", upstreamUsd: 0.003600, latencyMs: 1200, query: [{ name: "userName", required: true }], skill: T("user.mentions") },
  { name: "Twitter — Check Follow Relationship", description: "Returns whether one Twitter user follows another.", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/check_follow_relationship", method: "GET", upstreamUsd: 0.001200, latencyMs: 800, query: [{ name: "source_user_name", required: true }, { name: "target_user_name", required: true }], skill: T("user.check_follow_relationship") },
  { name: "Twitter — Search User By Keyword", description: "Find Twitter users matching a keyword.", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/search", method: "GET", upstreamUsd: 0.001200, latencyMs: 1000, query: [{ name: "keyword", required: true }], skill: T("user.search") },
  { name: "Twitter — Get User Verified Followers", description: "Verified followers of a Twitter user (by user_id).", provider: "twitter", category: "data", path: "/apis/v2/twitter/user/verifiedFollowers", method: "GET", upstreamUsd: 0.000440, latencyMs: 1000, query: [{ name: "user_id", required: true }], skill: T("user.verifiedFollowers") },
  { name: "Twitter — Get Tweets by IDs", description: "Hydrate one or many tweet IDs.", provider: "twitter", category: "data", path: "/apis/v2/twitter/tweets", method: "GET", upstreamUsd: 0.002200, latencyMs: 800, query: [{ name: "tweet_ids", required: true }], skill: T("tweets") },
  { name: "Twitter — Get Tweet Replies", description: "Fetch replies to a given tweet.", provider: "twitter", category: "data", path: "/apis/v2/twitter/tweet/replies", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "tweet_id", required: true }], skill: T("tweet.replies") },
  { name: "Twitter — Get User Profile About", description: "Profile 'About' / bio details for a Twitter user.", provider: "twitter", category: "data", path: "/apis/v2/twitter/user_about", method: "GET", upstreamUsd: 0.000440, latencyMs: 800, query: [{ name: "userName", required: true }], skill: T("user_about") },
  { name: "Twitter — Get Tweet Quotations", description: "Tweets that quote a given tweet.", provider: "twitter", category: "data", path: "/apis/v2/twitter/tweet/quotes", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "tweet_id", required: true }], skill: T("tweet.quotes") },
  { name: "Twitter — Get Tweet Retweeters", description: "Users who retweeted a given tweet.", provider: "twitter", category: "data", path: "/apis/v2/twitter/tweet/retweeters", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "tweet_id", required: true }], skill: T("tweet.retweeters") },
  { name: "Twitter — Get Tweet Thread Context", description: "Reconstruct the conversation thread context around a tweet.", provider: "twitter", category: "data", path: "/apis/v2/twitter/tweet/thread_context", method: "GET", upstreamUsd: 0.007000, latencyMs: 1500, query: [{ name: "tweet_id", required: true }], skill: T("tweet.thread_context") },
  { name: "Twitter — Get Article", description: "Fetch a Twitter long-form Article.", provider: "twitter", category: "data", path: "/apis/v2/twitter/article", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "article_id", required: true }], skill: T("article") },
  { name: "Twitter — Advanced Search", description: "Run a Twitter advanced-search query.", provider: "twitter", category: "data", path: "/apis/v2/twitter/tweet/advanced_search", method: "GET", upstreamUsd: 0.002200, latencyMs: 1200, query: [{ name: "queryType", required: true }, { name: "query", required: true }], skill: T("tweet.advanced_search") },
  { name: "Twitter — Get List Followers", description: "Followers of a Twitter list.", provider: "twitter", category: "data", path: "/apis/v2/twitter/list/followers", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "list_id", required: true }], skill: T("list.followers") },
  { name: "Twitter — Get List Members", description: "Members of a Twitter list.", provider: "twitter", category: "data", path: "/apis/v2/twitter/list/members", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "list_id", required: true }], skill: T("list.members") },
  { name: "Twitter — Get Community Info By Id", description: "Metadata for a Twitter Community.", provider: "twitter", category: "data", path: "/apis/v2/twitter/community/info", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "community_id", required: true }], skill: T("community.info") },
  { name: "Twitter — Get Community Members", description: "Members of a Twitter Community.", provider: "twitter", category: "data", path: "/apis/v2/twitter/community/members", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "community_id", required: true }], skill: T("community.members") },
  { name: "Twitter — Get Community Moderators", description: "Moderators of a Twitter Community.", provider: "twitter", category: "data", path: "/apis/v2/twitter/community/moderators", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "community_id", required: true }], skill: T("community.moderators") },
  { name: "Twitter — Get Community Tweets", description: "Tweets posted in a Twitter Community.", provider: "twitter", category: "data", path: "/apis/v2/twitter/community/tweets", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "community_id", required: true }], skill: T("community.tweets") },
  { name: "Twitter — Search Tweets From All Communities", description: "Search across tweets from all Twitter Communities.", provider: "twitter", category: "data", path: "/apis/v2/twitter/community/get_tweets_from_all_community", method: "GET", upstreamUsd: 0.002200, latencyMs: 1200, query: [{ name: "query", required: true }], skill: T("community.search_all") },
  { name: "Twitter — Get Trends By WOEID", description: "Trending topics for a Yahoo WOEID region.", provider: "twitter", category: "data", path: "/apis/v2/twitter/trends", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "woeid", required: true }], skill: T("trends") },
  { name: "Twitter — Get Space Detail", description: "Metadata for a Twitter Space.", provider: "twitter", category: "data", path: "/apis/v2/twitter/spaces/detail", method: "GET", upstreamUsd: 0.002200, latencyMs: 1000, query: [{ name: "space_id", required: true }], skill: T("spaces.detail") },
  { name: "Twitter — Post Tweet", description: "Publish a tweet on behalf of an OAuth-linked account.", provider: "twitter", category: "data", path: "/apis/v2/twitter/post_twitter", method: "POST", upstreamUsd: 0.010000, latencyMs: 1500, body: [{ name: "text", required: true }], skill: T("post_twitter"), requiresOAuth: true },
  { name: "Twitter — OAuth Twitter (link account)", description: "One-time OAuth handshake to link a Twitter account for write actions.", provider: "twitter", category: "data", path: "/apis/v2/twitter/auth_twitter", method: "POST", upstreamUsd: 0.001000, latencyMs: 1500, body: [{ name: "callback_url" }], skill: T("auth_twitter") },
  { name: "Twitter — Follow User", description: "Follow another Twitter user (OAuth required).", provider: "twitter", category: "data", path: "/apis/v2/twitter/follow_twitter", method: "POST", upstreamUsd: 0.018000, latencyMs: 1500, body: [{ name: "target_user_name", required: true }], skill: T("follow_twitter"), requiresOAuth: true },
  { name: "Twitter — Unfollow User", description: "Unfollow a Twitter user (OAuth required).", provider: "twitter", category: "data", path: "/apis/v2/twitter/unfollow_twitter", method: "POST", upstreamUsd: 0.018000, latencyMs: 1500, body: [{ name: "target_user_name", required: true }], skill: T("unfollow_twitter"), requiresOAuth: true },
  { name: "Twitter — Like Tweet", description: "Like a tweet (OAuth required).", provider: "twitter", category: "data", path: "/apis/v2/twitter/like_twitter", method: "POST", upstreamUsd: 0.012000, latencyMs: 1500, body: [{ name: "tweet_id", required: true }], skill: T("like_twitter"), requiresOAuth: true },
  { name: "Twitter — Unlike Tweet", description: "Remove a like from a tweet (OAuth required).", provider: "twitter", category: "data", path: "/apis/v2/twitter/unlike_twitter", method: "POST", upstreamUsd: 0.012000, latencyMs: 1500, body: [{ name: "tweet_id", required: true }], skill: T("unlike_twitter"), requiresOAuth: true },

  // ─── Search & Prediction Markets (20) ─────────────────────────────
  { name: "Tavily Search", description: "AI-grade web search with summarised results.", provider: "tavily", category: "data", path: "/apis/v2/tavily/search", method: "POST", upstreamUsd: 0.009600, latencyMs: 2500, body: [{ name: "query", required: true }, { name: "search_depth", defaultValue: "basic" }], skill: "tavily.search" },
  { name: "Tavily Extract", description: "Extract clean content from one or more URLs.", provider: "tavily", category: "data", path: "/apis/v2/tavily/extract", method: "POST", upstreamUsd: 0.009600, latencyMs: 2500, body: [{ name: "urls", required: true }], skill: "tavily.extract" },
  { name: "Tavily Crawl", description: "Crawl a site starting at a seed URL.", provider: "tavily", category: "data", path: "/apis/v2/tavily/crawl", method: "POST", upstreamUsd: 0.009600, latencyMs: 4000, body: [{ name: "url", required: true }], skill: "tavily.crawl" },
  { name: "Tavily Map", description: "Build a map of pages discovered from a seed URL.", provider: "tavily", category: "data", path: "/apis/v2/tavily/map", method: "POST", upstreamUsd: 0.009600, latencyMs: 4000, body: [{ name: "url", required: true }], skill: "tavily.map" },
  { name: "Polymarket — Markets", description: "Browse Polymarket prediction markets.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/markets", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, query: [{ name: "status", required: true, defaultValue: "open" }], skill: "polymarket.markets" },
  { name: "Polymarket — Events", description: "Polymarket events feed.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/events", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, query: [{ name: "status", defaultValue: "open" }], skill: "polymarket.events" },
  { name: "Polymarket — Orders", description: "Recent orders on Polymarket.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/orders", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, skill: "polymarket.orders" },
  { name: "Polymarket — Orderbooks", description: "Orderbook snapshots from Polymarket.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/orderbooks", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, skill: "polymarket.orderbooks" },
  { name: "Polymarket — Activity", description: "Recent trade activity on Polymarket.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/activity", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, skill: "polymarket.activity" },
  { name: "Polymarket — Market Price", description: "Current price for a Polymarket token.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/market-price/{token_id}", method: "GET", upstreamUsd: 0.010000, latencyMs: 1000, pathParams: ["token_id"], skill: "polymarket.market_price" },
  { name: "Polymarket — Candlesticks", description: "Candlestick chart data for a Polymarket market.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/candlesticks", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, query: [{ name: "market", required: true }], skill: "polymarket.candlesticks" },
  { name: "Polymarket — Wallet Positions", description: "Open positions held by a Polymarket wallet.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/positions/wallet/{wallet_address}", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, pathParams: ["wallet_address"], skill: "polymarket.positions" },
  { name: "Polymarket — Wallet", description: "Wallet info for a Polymarket account.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/wallet", method: "GET", upstreamUsd: 0.010000, latencyMs: 1000, query: [{ name: "address", required: true }], skill: "polymarket.wallet" },
  { name: "Polymarket — Wallet PnL", description: "Realised P&L for a Polymarket wallet.", provider: "polymarket", category: "data", path: "/apis/v2/polymarket/wallet/pnl", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, query: [{ name: "address", required: true }], skill: "polymarket.wallet_pnl" },
  { name: "Kalshi — Markets", description: "Browse Kalshi event-contract markets.", provider: "kalshi", category: "data", path: "/apis/v2/kalshi/markets", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, query: [{ name: "status", required: true, defaultValue: "open" }], skill: "kalshi.markets" },
  { name: "Kalshi — Trades", description: "Recent trades on Kalshi.", provider: "kalshi", category: "data", path: "/apis/v2/kalshi/trades", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, skill: "kalshi.trades" },
  { name: "Kalshi — Market Price", description: "Current price for a Kalshi market ticker.", provider: "kalshi", category: "data", path: "/apis/v2/kalshi/market-price/{market_ticker}", method: "GET", upstreamUsd: 0.010000, latencyMs: 1000, pathParams: ["market_ticker"], skill: "kalshi.market_price" },
  { name: "Kalshi — Orderbooks", description: "Orderbook snapshots from Kalshi.", provider: "kalshi", category: "data", path: "/apis/v2/kalshi/orderbooks", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, skill: "kalshi.orderbooks" },
  { name: "Matching Markets — Sports", description: "List sports covered by Kalshi/Polymarket cross-matching.", provider: "matching-markets", category: "data", path: "/apis/v2/matching-markets/sports", method: "GET", upstreamUsd: 0.010000, latencyMs: 1000, query: [{ name: "kalshi_ticker" }, { name: "polymarket_market_slug" }], skill: "matching.sports" },
  { name: "Matching Markets — Sport by Date", description: "Cross-matched sports markets for a given sport and date.", provider: "matching-markets", category: "data", path: "/apis/v2/matching-markets/sports/{sport}", method: "GET", upstreamUsd: 0.010000, latencyMs: 1200, pathParams: ["sport"], query: [{ name: "kalshi_ticker" }, { name: "polymarket_market_slug" }], skill: "matching.sport_by_date" },

  // ─── Financial (22) ───────────────────────────────────────────────
  { name: "Financial — Analyst Estimates", description: "Wall Street analyst estimates for a ticker.", provider: "financial", category: "data", path: "/apis/v2/financial/analyst-estimates", method: "GET", upstreamUsd: 0.120000, latencyMs: 1800, query: [{ name: "ticker", required: true }], skill: F("analyst_estimates") },
  { name: "Financial — Company Facts", description: "High-level company facts for a ticker.", provider: "financial", category: "data", path: "/apis/v2/financial/company/facts", method: "GET", upstreamUsd: 0.024000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("company_facts") },
  { name: "Financial — Earnings", description: "Earnings calendar / results for a ticker.", provider: "financial", category: "data", path: "/apis/v2/financial/earnings", method: "GET", upstreamUsd: 0.012000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("earnings") },
  { name: "Financial — Earnings Press Releases", description: "Earnings press releases (limited ticker coverage).", provider: "financial", category: "data", path: "/apis/v2/financial/earnings/press-releases", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("earnings_press_releases") },
  { name: "Financial — Financial Metrics Historical", description: "Historical financial metrics time series.", provider: "financial", category: "data", path: "/apis/v2/financial/financial-metrics", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("financial_metrics_historical") },
  { name: "Financial — Financial Metrics Snapshot", description: "Latest financial metrics snapshot.", provider: "financial", category: "data", path: "/apis/v2/financial/financial-metrics/snapshot", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("financial_metrics_snapshot") },
  { name: "Financial — Income Statements", description: "Annual / quarterly income statements.", provider: "financial", category: "data", path: "/apis/v2/financial/financials/income-statements", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("income_statements") },
  { name: "Financial — Balance Sheets", description: "Annual / quarterly balance sheets.", provider: "financial", category: "data", path: "/apis/v2/financial/financials/balance-sheets", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("balance_sheets") },
  { name: "Financial — Cash Flow Statements", description: "Annual / quarterly cash-flow statements.", provider: "financial", category: "data", path: "/apis/v2/financial/financials/cash-flow-statements", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("cash_flow_statements") },
  { name: "Financial — All Financial Statements", description: "Income, balance, cash-flow in one call (premium).", provider: "financial", category: "data", path: "/apis/v2/financial/financials", method: "GET", upstreamUsd: 0.120000, latencyMs: 2200, query: [{ name: "ticker", required: true }], skill: F("financials_all") },
  { name: "Financial — Insider Trades", description: "SEC Form-4 insider transactions for a ticker.", provider: "financial", category: "data", path: "/apis/v2/financial/insider-trades", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("insider_trades") },
  { name: "Financial — Institutional Ownership", description: "13F institutional ownership for a ticker.", provider: "financial", category: "data", path: "/apis/v2/financial/institutional-ownership", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("institutional_ownership") },
  { name: "Financial — Historical Interest Rates", description: "Historical macro interest-rate series.", provider: "financial", category: "data", path: "/apis/v2/financial/macro/interest-rates", method: "GET", upstreamUsd: 0.024000, latencyMs: 1200, skill: F("interest_rates_historical") },
  { name: "Financial — Latest Interest Rates", description: "Latest macro interest-rate snapshot.", provider: "financial", category: "data", path: "/apis/v2/financial/macro/interest-rates/snapshot", method: "GET", upstreamUsd: 0.024000, latencyMs: 1000, skill: F("interest_rates_snapshot") },
  { name: "Financial — Company News", description: "Recent news headlines for a company.", provider: "financial", category: "data", path: "/apis/v2/financial/news", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("company_news") },
  { name: "Financial — Stock Screener", description: "Run a stock screener with filter criteria.", provider: "financial", category: "data", path: "/apis/v2/financial/financials/search/screener", method: "POST", upstreamUsd: 0.012000, latencyMs: 1500, body: [{ name: "filters", required: true }], skill: F("screener") },
  { name: "Financial — Search Financials Line Items", description: "Search across normalized financial line items.", provider: "financial", category: "data", path: "/apis/v2/financial/financials/search/line-items", method: "POST", upstreamUsd: 0.012000, latencyMs: 1500, body: [{ name: "query", required: true }], skill: F("line_items_search") },
  { name: "Financial — SEC Filings By Company", description: "List SEC filings for a company.", provider: "financial", category: "data", path: "/apis/v2/financial/filings", method: "GET", upstreamUsd: 0.024000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("filings") },
  { name: "Financial — SEC Filing Raw Items", description: "Raw item-level extracts from a specific SEC filing.", provider: "financial", category: "data", path: "/apis/v2/financial/filings/items", method: "GET", upstreamUsd: 0.024000, latencyMs: 1500, query: [{ name: "filing_id", required: true }], skill: F("filing_items") },
  { name: "Financial — Segmented Revenue", description: "Segment-level revenue breakdown.", provider: "financial", category: "data", path: "/apis/v2/financial/financials/segmented-revenues", method: "GET", upstreamUsd: 0.048000, latencyMs: 1500, query: [{ name: "ticker", required: true }], skill: F("segmented_revenues") },
  { name: "Financial — Stock Prices Historical", description: "Historical OHLCV stock prices.", provider: "financial", category: "data", path: "/apis/v2/financial/prices", method: "GET", upstreamUsd: 0.024000, latencyMs: 1200, query: [{ name: "ticker", required: true }], skill: F("prices_historical") },
  { name: "Financial — Stock Prices Snapshot", description: "Latest stock price snapshot.", provider: "financial", category: "data", path: "/apis/v2/financial/prices/snapshot", method: "GET", upstreamUsd: 0.024000, latencyMs: 1000, query: [{ name: "ticker", required: true }], skill: F("prices_snapshot") },

  // ─── Scholar & Search (4) ────────────────────────────────────────
  { name: "Scholar Search", description: "Search academic papers (Scholar index).", provider: "scholar", category: "data", path: "/apis/v2/scholar/search/scholar", method: "POST", upstreamUsd: 0.002400, latencyMs: 1500, query: [{ name: "query", required: true }], skill: "scholar.search" },
  { name: "Web Search (Scholar provider)", description: "General web search via the Scholar provider.", provider: "scholar", category: "data", path: "/apis/v2/scholar/search/web", method: "POST", upstreamUsd: 0.002400, latencyMs: 1500, query: [{ name: "query", required: true }], skill: "scholar.web" },
  { name: "Mixed Smart Search", description: "Blended scholar + web smart search.", provider: "scholar", category: "data", path: "/apis/v2/scholar/search/mixed", method: "POST", upstreamUsd: 0.002400, latencyMs: 1500, query: [{ name: "query", required: true }], skill: "scholar.mixed" },
  { name: "Explain Search Results", description: "Follow-up explanation for a previous search result.", provider: "scholar", category: "data", path: "/apis/v2/scholar/search/explain", method: "POST", upstreamUsd: 0.002400, latencyMs: 1800, body: [{ name: "search_id", required: true }], skill: "scholar.explain" },

  // ─── Perplexity AI (4) ───────────────────────────────────────────
  { name: "Perplexity Sonar", description: "Perplexity Sonar — fast online-LLM with citations.", provider: "perplexity", category: "llm", path: "/apis/v2/perplexity/sonar", method: "POST", upstreamUsd: 0.012000, latencyMs: 4000, body: [{ name: "model", required: true, defaultValue: "sonar" }, { name: "messages", required: true }], skill: "perplexity.sonar" },
  { name: "Perplexity Sonar Pro", description: "Perplexity Sonar Pro — higher quality online answers.", provider: "perplexity", category: "llm", path: "/apis/v2/perplexity/sonar-pro", method: "POST", upstreamUsd: 0.012000, latencyMs: 5000, body: [{ name: "model", required: true, defaultValue: "sonar-pro" }, { name: "messages", required: true }], skill: "perplexity.sonar_pro" },
  { name: "Perplexity Sonar Reasoning Pro", description: "Perplexity Sonar Reasoning Pro — chain-of-thought online LLM.", provider: "perplexity", category: "llm", path: "/apis/v2/perplexity/sonar-reasoning-pro", method: "POST", upstreamUsd: 0.012000, latencyMs: 6000, body: [{ name: "model", required: true, defaultValue: "sonar-reasoning-pro" }, { name: "messages", required: true }], skill: "perplexity.sonar_reasoning_pro" },
  { name: "Perplexity Sonar Deep Research", description: "Perplexity Sonar Deep Research — long-horizon research mode.", provider: "perplexity", category: "llm", path: "/apis/v2/perplexity/sonar-deep-research", method: "POST", upstreamUsd: 0.012000, latencyMs: 12000, body: [{ name: "model", required: true, defaultValue: "sonar-deep-research" }, { name: "messages", required: true }], skill: "perplexity.sonar_deep_research" },

  // ─── YouTube (1) ─────────────────────────────────────────────────
  { name: "YouTube Search", description: "Search YouTube videos (engine=youtube).", provider: "youtube", category: "data", path: "/apis/v2/youtube/search", method: "GET", upstreamUsd: 0.002400, latencyMs: 1500, query: [{ name: "q", required: true }, { name: "engine", required: true, defaultValue: "youtube" }], skill: "youtube.search" },

  // ─── CoinGecko (21) ──────────────────────────────────────────────
  { name: "CoinGecko — Coins List (ID Map)", description: "Full CoinGecko coin ID/symbol mapping.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/list", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, skill: C("coins.list") },
  { name: "CoinGecko — Coins List With Market Data", description: "Top coins by market cap with market metrics.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/markets", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, query: [{ name: "vs_currency", required: true, defaultValue: "usd" }], skill: C("coins.markets") },
  { name: "CoinGecko — Coin Data By ID", description: "Full coin profile + market data by CoinGecko id.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, pathParams: ["id"], skill: C("coin.by_id") },
  { name: "CoinGecko — Coin Tickers By ID", description: "Exchange-level tickers for a coin.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}/tickers", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id"], skill: C("coin.tickers") },
  { name: "CoinGecko — Coin Historical Data By ID", description: "Coin price snapshot at a given date.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}/history", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id"], query: [{ name: "date", required: true }], skill: C("coin.history") },
  { name: "CoinGecko — Coin Market Chart", description: "Historical price/market-cap/volume chart.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}/market_chart", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id"], query: [{ name: "vs_currency", required: true, defaultValue: "usd" }, { name: "days", required: true, defaultValue: "1" }], skill: C("coin.market_chart") },
  { name: "CoinGecko — Coin Market Chart Range", description: "Coin market chart between two unix timestamps.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}/market_chart/range", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id"], query: [{ name: "vs_currency", required: true, defaultValue: "usd" }, { name: "from", required: true }, { name: "to", required: true }], skill: C("coin.market_chart_range") },
  { name: "CoinGecko — Coin OHLC Chart", description: "OHLC chart data for a coin.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}/ohlc", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id"], query: [{ name: "vs_currency", required: true, defaultValue: "usd" }, { name: "days", required: true, defaultValue: "1" }], skill: C("coin.ohlc") },
  { name: "CoinGecko — Coin Data By Token Address", description: "Coin profile by on-chain contract address.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}/contract/{contract_address}", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id", "contract_address"], skill: C("coin.by_contract") },
  { name: "CoinGecko — Coin Market Chart By Token Address", description: "Market chart for a coin identified by contract address.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/{id}/contract/{contract_address}/market_chart", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id", "contract_address"], query: [{ name: "vs_currency", required: true, defaultValue: "usd" }, { name: "days", required: true, defaultValue: "1" }], skill: C("coin.contract_market_chart") },
  { name: "CoinGecko — Coins Categories List (ID Map)", description: "List of CoinGecko coin categories.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/categories/list", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, skill: C("categories.list") },
  { name: "CoinGecko — Coins Categories With Market Data", description: "Coin categories with market metrics.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/coins/categories", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, skill: C("categories") },
  { name: "CoinGecko — Exchanges List With Data", description: "Exchanges with trading volume + trust score.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/exchanges", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, skill: C("exchanges") },
  { name: "CoinGecko — Exchanges List (ID Map)", description: "List of exchange IDs and names.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/exchanges/list", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, skill: C("exchanges.list") },
  { name: "CoinGecko — Exchange Data By ID", description: "Single exchange profile.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/exchanges/{id}", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, pathParams: ["id"], skill: C("exchange.by_id") },
  { name: "CoinGecko — Exchange Tickers By ID", description: "Tickers traded on a specific exchange.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/exchanges/{id}/tickers", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, pathParams: ["id"], skill: C("exchange.tickers") },
  { name: "CoinGecko — Coin Price By IDs/Symbols", description: "Spot price lookup by CoinGecko IDs.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/simple/price", method: "GET", upstreamUsd: 0.008000, latencyMs: 600, query: [{ name: "ids", required: true }, { name: "vs_currencies", required: true, defaultValue: "usd" }], skill: C("simple.price") },
  { name: "CoinGecko — Token Price By Address", description: "Token price by chain id + contract address.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/simple/token_price/{id}", method: "GET", upstreamUsd: 0.008000, latencyMs: 800, pathParams: ["id"], query: [{ name: "contract_addresses", required: true }, { name: "vs_currencies", required: true, defaultValue: "usd" }], skill: C("simple.token_price") },
  { name: "CoinGecko — Supported Currencies", description: "List of supported quote currencies.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/simple/supported_vs_currencies", method: "GET", upstreamUsd: 0.008000, latencyMs: 600, skill: C("simple.supported_vs_currencies") },
  { name: "CoinGecko — Trending Search List", description: "Top trending coins on CoinGecko search.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/search/trending", method: "GET", upstreamUsd: 0.008000, latencyMs: 600, skill: C("search.trending") },
  { name: "CoinGecko — Crypto News", description: "Latest crypto news headlines.", provider: "coingecko", category: "data", path: "/apis/v2/coingecko/news", method: "GET", upstreamUsd: 0.008000, latencyMs: 1000, skill: C("news") },
];

/** +10% QuickSilver fee, ceiled to 6 decimals. */
export function quicksilverPriceUsd(upstream: number): number {
  return Math.ceil(upstream * 1.10 * 1_000_000) / 1_000_000;
}

/** Upstream cents → fee cents. */
export function quicksilverFeeUsd(upstream: number): number {
  return Math.round((quicksilverPriceUsd(upstream) - upstream) * 1_000_000) / 1_000_000;
}
