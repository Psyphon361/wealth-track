export type AssetType = "fd" | "rd" | "stock" | "bond" | "mf" | "gold" | "cash" | "pf" | "nps" | "other";

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  fd: "Fixed Deposits",
  rd: "Recurring Deposits",
  stock: "Stocks",
  bond: "Bonds",
  mf: "Mutual Funds",
  gold: "Gold & Silver",
  cash: "Cash & Savings",
  pf: "EPF & PPF",
  nps: "NPS",
  other: "Other",
};

export type Compounding =
  | "monthly"
  | "quarterly"
  | "half_yearly"
  | "yearly"
  | "simple";
export type PayoutType = "cumulative" | "payout";
export type Exchange = "NSE" | "BSE";
export type BondType = "government" | "corporate" | "tax_free" | "sgb" | "other";
export type MFCategory =
  | "equity"
  | "debt"
  | "hybrid"
  | "index"
  | "elss"
  | "liquid"
  | "other";

export const COMPOUNDING_LABELS: Record<Compounding, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Half-yearly",
  yearly: "Yearly",
  simple: "Simple",
};

export const PAYOUT_TYPE_LABELS: Record<PayoutType, string> = {
  cumulative: "Cumulative",
  payout: "Payout",
};

export const EXCHANGE_LABELS: Record<Exchange, string> = {
  NSE: "NSE",
  BSE: "BSE",
};

export const BOND_TYPE_LABELS: Record<BondType, string> = {
  government: "Government",
  corporate: "Corporate",
  tax_free: "Tax-free",
  sgb: "SGB",
  other: "Other",
};

export type CashKind = "savings" | "current" | "cash" | "other";

export const CASH_KIND_LABELS: Record<CashKind, string> = {
  savings: "Savings account",
  current: "Current account",
  cash: "Cash in hand",
  other: "Other",
};

export type PfKind = "epf" | "vpf" | "ppf";

export const PF_KIND_LABELS: Record<PfKind, string> = {
  epf: "EPF",
  vpf: "VPF",
  ppf: "PPF",
};

export type NpsTier = "I" | "II";
export type NpsAssetClass = "E" | "C" | "G" | "A" | "other";

export const NPS_TIER_LABELS: Record<NpsTier, string> = {
  I: "Tier I",
  II: "Tier II",
};

export const NPS_ASSET_CLASS_LABELS: Record<NpsAssetClass, string> = {
  E: "Equity",
  C: "Corporate debt",
  G: "Govt securities",
  A: "Alternative",
  other: "Other",
};

export type GoldForm = "jewellery" | "coin" | "bar" | "digital";
export type GoldMetal = "gold" | "silver";
export type GoldPurity = "999" | "995" | "916" | "750" | "585" | "925";

export const GOLD_METAL_LABELS: Record<GoldMetal, string> = {
  gold: "Gold",
  silver: "Silver",
};

/** Purities valid per metal (same rule as the API). */
export const GOLD_PURITIES_BY_METAL: Record<GoldMetal, GoldPurity[]> = {
  gold: ["999", "995", "916", "750", "585"],
  silver: ["999", "925"],
};

export const GOLD_FORM_LABELS: Record<GoldForm, string> = {
  jewellery: "Jewellery",
  coin: "Coin",
  bar: "Bar",
  digital: "Digital",
};

export const GOLD_PURITY_LABELS: Record<GoldPurity, string> = {
  "999": "24K (999)",
  "995": "24K (995)",
  "916": "22K (916)",
  "750": "18K (750)",
  "585": "14K (585)",
  "925": "925 (sterling)",
};

/** Purity label for a holding; 999 reads differently for gold (24K) and silver (fine). */
export function goldPurityLabel(metal: GoldMetal, purity: GoldPurity): string {
  if (metal === "silver" && purity === "999") return "999 (fine)";
  return GOLD_PURITY_LABELS[purity];
}

/** Purity filter facet labels: 999 is shared by both metals. */
export const GOLD_PURITY_FACET_LABELS: Record<GoldPurity, string> = {
  ...GOLD_PURITY_LABELS,
  "999": "999 (24K / fine)",
};

export const MF_CATEGORY_LABELS: Record<MFCategory, string> = {
  equity: "Equity",
  debt: "Debt",
  hybrid: "Hybrid",
  index: "Index",
  elss: "ELSS",
  liquid: "Liquid",
  other: "Other",
};

// Input types (request bodies)

export interface FixedDepositInput {
  issuer_id: number | null;
  bank: string;
  label: string | null;
  principal: number;
  rate: number;
  start_date: string;
  tenure_years: number;
  tenure_months: number;
  tenure_days: number;
  compounding: Compounding;
  payout_type: PayoutType;
  notes: string | null;
}

export interface RecurringDepositInput {
  issuer_id: number | null;
  bank: string;
  label: string | null;
  monthly_instalment: number;
  rate: number;
  start_date: string;
  tenure_years: number;
  tenure_months: number;
  tenure_days: number;
  compounding: Compounding;
  notes: string | null;
}

export type FdIssuerCategory =
  | "public_sector"
  | "private_sector"
  | "small_finance"
  | "foreign"
  | "regional_rural"
  | "local_area"
  | "payments"
  | "state_coop"
  | "district_coop"
  | "urban_coop"
  | "nbfc"
  | "hfc"
  | "post_office";

export const FD_ISSUER_CATEGORY_LABELS: Record<FdIssuerCategory, string> = {
  public_sector: "Public sector bank",
  private_sector: "Private bank",
  small_finance: "Small finance bank",
  foreign: "Foreign bank",
  regional_rural: "Regional rural bank",
  local_area: "Local area bank",
  payments: "Payments bank",
  state_coop: "State co-op bank",
  district_coop: "District co-op bank",
  urban_coop: "Urban co-op bank",
  nbfc: "NBFC",
  hfc: "Housing finance co.",
  post_office: "India Post",
};

export interface FdIssuer {
  id: number;
  code: string;
  name: string;
  short_name: string | null;
  category: FdIssuerCategory;
  regulator: string | null;
  reg_no: string | null;
  dicgc_insured: boolean | null;
  accepts_deposits: boolean;
  merged_into: { id: number; name: string } | null;
  merged_on: string | null;
  is_active: boolean;
}

export interface StockMaster {
  id: number;
  isin: string;
  kind: "stock" | "etf";
  name: string;
  nse_symbol: string | null;
  nse_series: string | null;
  bse_code: string | null;
  bse_symbol: string | null;
  bse_group: string | null;
  face_value: number | null;
  is_active: boolean;
}

export interface BondMaster {
  id: number;
  isin: string;
  name: string;
  issuer: string | null;
  nse_symbol: string | null;
  nse_series: string | null;
  face_value: number | null;
  coupon_rate: number | null;
  maturity_date: string | null;
  bond_type: BondType;
  is_active: boolean;
  issue_date: string | null;
  issue_price: number | null;
  rating: string | null;
  rating_agency: string | null;
  rating_as_of: string | null;
  coupon_type: string | null;
  interest_frequency: string | null;
}

export interface StockInput {
  master_id: number | null;
  name: string;
  symbol: string | null;
  exchange: Exchange;
  broker: string | null;
  quantity: number;
  avg_buy_price: number;
  buy_date: string;
  notes: string | null;
}

export interface BondInput {
  master_id: number | null;
  name: string;
  isin: string | null;
  issuer: string;
  bond_type: BondType;
  platform: string | null;
  quantity: number;
  face_value: number | null;
  purchase_price: number;
  invested_amount: number;
  purchase_date: string;
  ytm: number;
  maturity_date: string;
  notes: string | null;
}

export type MfPlan = "direct" | "regular";
export type MfOption = "growth" | "idcw" | "bonus" | "other";

export interface MfScheme {
  scheme_code: number;
  name: string;
  amc: string;
  plan: MfPlan | null;
  option: MfOption | null;
  idcw_frequency: string | null;
  amfi_category: string | null;
  category: MFCategory;
  nav: number | null;
  nav_date: string | null;
  isin_growth_payout: string | null;
  isin_reinvest: string | null;
}

export interface MfNavResponse {
  scheme_code: number;
  requested_date: string;
  nav_date: string;
  nav: number;
  source: "latest" | "history";
}

export interface NpsScheme {
  scheme_id: string;
  scheme_name: string;
  pfm_name: string;
  tier: NpsTier | null;
  asset_class: NpsAssetClass;
  nav: number | null;
  nav_date: string | null;
}

export interface GoldRateResponse {
  metal?: GoldMetal;
  purity: string;
  requested_date: string;
  rate_date: string;
  rate_per_gram: number;
}

export interface MutualFundInput {
  scheme_code: number | null;
  scheme_name: string;
  platform: string | null;
  category: MFCategory;
  units: number;
  avg_nav: number;
  invested_amount: number;
  purchase_date: string;
  notes: string | null;
}

export interface GoldInput {
  name: string;
  metal: GoldMetal;
  form: GoldForm;
  purity: GoldPurity;
  weight_grams: number;
  purchase_date: string;
  invested_amount: number;
  notes: string | null;
}

export interface CashInput {
  name: string;
  kind: CashKind;
  balance: number;
  interest_rate: number | null;
  balance_date: string;
  notes: string | null;
}

export interface OtherInput {
  name: string;
  category: string;
  current_value: number;
  value_date: string;
  invested_amount: number | null;
  acquired_on: string | null;
  notes: string | null;
}

export interface PfInput {
  name: string;
  kind: PfKind;
  balance: number;
  balance_date: string;
  interest_rate: number;
  contributed: number | null;
  monthly_contribution?: number | null;
  opened_on: string | null;
  notes: string | null;
}

export interface NpsInput {
  scheme_id: string;
  units: number;
  contributed: number;
  start_date: string;
  notes: string | null;
}

// CAS import

export interface CasExistingHolding {
  id: number;
  units: number;
  invested_amount: number;
  avg_nav: number;
  purchase_date: string;
  has_sales: boolean;
}

export interface CasTransaction {
  date: string;
  type: "purchase" | "redemption";
  amount: number;
  units: number;
}

export interface CasPreviewRow {
  key: string;
  scheme_code: number | null;
  scheme_name: string;
  amc: string;
  plan: MfPlan | null;
  option: MfOption | null;
  category: MFCategory;
  isin: string;
  folios: string[];
  units: number;
  invested_amount: number;
  avg_nav: number;
  purchase_date: string | null;
  current_value: number | null;
  existing: CasExistingHolding[];
  has_sales: boolean;
  transactions: CasTransaction[];
  importable: boolean;
  issue: string | null;
}

export interface CasPreview {
  statement_from: string;
  statement_to: string;
  rows: CasPreviewRow[];
  hidden_zero: number;
}

export interface CasCommitRow {
  action: "create" | "update";
  holding_id: number | null;
  scheme_code: number | null;
  scheme_name: string;
  category: MFCategory;
  units: number;
  avg_nav: number;
  invested_amount: number;
  purchase_date: string | null;
  transactions: CasTransaction[];
}

export interface CasCommitResult {
  message: string;
  description: string;
  created: number;
  updated: number;
}

// Record types (responses)

export interface RecordFields {
  id: number;
  created_at: string;
  updated_at: string;
}

export type FixedDeposit = FixedDepositInput & RecordFields;
export type RecurringDeposit = RecurringDepositInput & RecordFields;
export type Stock = StockInput & RecordFields;
export type Bond = BondInput & RecordFields;
export type MutualFund = MutualFundInput & RecordFields;
export type Gold = GoldInput & RecordFields;
export type Cash = CashInput & RecordFields;
export type Pf = PfInput & RecordFields;
export type Other = OtherInput & RecordFields;
export type Nps = NpsInput &
  RecordFields & {
    scheme_name: string;
    pfm_name: string;
    tier: NpsTier | null;
    asset_class: NpsAssetClass;
  };

export type AssetRecord =
  | FixedDeposit
  | RecurringDeposit
  | Stock
  | Bond
  | MutualFund
  | Gold
  | Cash
  | Pf
  | Nps
  | Other;

// Portfolio

export type ExitSummary = { id: number; kind: "maturity" | "sale"; date: string; quantity: number | null; amount: number; cost: number; charges: number; destination: "cash" | "none"; cash_holding_id: number | null; new_holding_id: number | null; new_asset_type: "fd" | "rd" | null; reinvested: number; left_in_account: number | null };
/** What a holding was paid from (api/app/schemas/fundings.py). */
export type PaidFrom = { cash_holding_id: number | null; cash_name: string | null; amount: number; date: string; adjustable?: boolean; reason?: "type" | "account_gone" | "account_deleted" | "out_of_sync" | null };
export type UnsettledItem = { type: "fd" | "rd" | "bond"; id: number; name: string; maturity_date: string; amount: number };
export type Unsettled = { count: number; amount: number; items: UnsettledItem[] };

export interface ComputedFields {
  invested: number;
  current_value: number;
  gain: number;
  gain_pct: number;
  interest_received?: number | null;
  maturity_date?: string;
  status: "active" | "matured" | "sold";
  closed_on: string | null;
  settled: boolean;
  exit: ExitSummary | null;
  /** The cash account this holding was paid from; null for outside money. */
  paid_from: PaidFrom | null;
  /** What a matured, unsettled deposit or bond pays out; null otherwise. */
  maturity_amount: number | null;
}

export type PortfolioItem = AssetRecord & ComputedFields;

export interface Totals {
  invested: number;
  current_value: number;
  gain: number;
  gain_pct: number;
}

export interface PortfolioGroup {
  type: AssetType;
  label: string;
  items: PortfolioItem[];
  totals: Totals;
}

export interface PortfolioResponse {
  groups: PortfolioGroup[];
}

export interface DashboardByType {
  type: AssetType;
  label: string;
  count: number;
  matured_count: number;
  closed_count: number;
  invested: number;
  current: number;
  allocation_pct: number;
  gain: number | null;
  gain_pct: number | null;
  gain_base: number;
  day_change: number | null;
}

export interface AttentionMaturing {
  type: AssetType;
  id: number;
  name: string;
  date: string;
  days_left: number;
  amount: number | null;
  approximate: boolean;
  rate: number | null;
}

export interface AttentionStale {
  type: AssetType;
  id: number;
  name: string;
  as_of: string;
}

export interface AttentionSip {
  id: number;
  fund_name: string;
  mutual_fund_id: number | null;
  amount: number;
  next_date: string;
}

export interface Attention {
  maturing: AttentionMaturing[];
  stale: AttentionStale[];
  sips: AttentionSip[];
  counts: { maturing: number; stale: number; sips: number };
}

export interface DashboardResponse {
  total_invested: number;
  total_current: number;
  total_gain: number;
  gain_pct: number;
  /** 1-day change over market-linked holdings; null when no holding has a figure. */
  day_change: number | null;
  day_change_pct: number | null;
  day_change_as_of: string | null;
  by_type: DashboardByType[];
  unsettled: Unsettled;
  attention: Attention;
}

// Holdings grids (GET /holdings/{type})

export type HoldingStatus = "active" | "matured" | "sold";
export type SortDir = "asc" | "desc";

export type FixedDepositItem = FixedDeposit & ComputedFields & { xirr?: number | null };
export type RecurringDepositItem = RecurringDeposit & ComputedFields & { xirr?: number | null };
export type StockItem = Stock &
  ComputedFields & {
    xirr?: number | null;
    price: number | null;
    prev_close: number | null;
    day_change_pct: number | null;
    price_time: string | null;
    price_source: "bhavcopy" | null;
  };
export type BondItem = Bond & ComputedFields & { xirr?: number | null };
export type MutualFundItem = MutualFund &
  ComputedFields & {
    nav: number | null;
    nav_date: string | null;
    prev_nav: number | null;
    prev_nav_date: string | null;
    day_change: number | null;
    day_change_pct: number | null;
    // MF XIRR (grid rows and details)
    xirr?: number | null;
    xirr_basis?: "transactions" | "purchase_date" | null;
    xirr_transactions?: number;
    /** The holding's SIP (the running one when several exist); null when none. */
    sip?: SipSummary | null;
  };

export type GoldItem = Gold &
  ComputedFields & {
    rate_per_gram: number | null;
    rate_date: string | null;
    xirr?: number | null;
  };

export type CashItem = Cash &
  ComputedFields & {
    /** As-of date older than 6 months (from the API). */
    stale?: boolean;
    xirr?: number | null;
  };

/** Gain is null when no invested amount was entered. */
export type OtherItem = Other &
  Omit<ComputedFields, "gain" | "gain_pct"> & {
    stale?: boolean;
    gain: number | null;
    gain_pct: number | null;
    xirr?: number | null;
  };

export type PfItem = Pf &
  Omit<ComputedFields, "maturity_date"> & {
    stale?: boolean;
    accrued_interest: number;
    added_contributions: number;
    added_months: number;
    maturity_date: string | null;
    extended_until: string | null;
    xirr?: number | null;
  };

export type NpsItem = Nps &
  ComputedFields & {
    nav: number | null;
    nav_date: string | null;
    prev_nav: number | null;
    prev_nav_date: string | null;
    day_change: number | null;
    day_change_pct: number | null;
  };

export type HoldingRow =
  | FixedDepositItem
  | RecurringDepositItem
  | StockItem
  | BondItem
  | MutualFundItem
  | GoldItem
  | CashItem
  | PfItem
  | NpsItem
  | OtherItem;

export interface FacetValue {
  value: string;
  count: number;
}

export interface HoldingsSummary {
  count: number;
  matured_count: number;
  closed_count: number;
  invested: number;
  current_value: number;
  gain: number;
  gain_pct: number;
}

export interface HoldingsResponse<TRow extends HoldingRow = HoldingRow> {
  items: TRow[];
  total: number;
  page: number;
  page_size: number;
  page_count: number;
  summary: HoldingsSummary;
  facets: Record<string, FacetValue[]>;
  prices_as_of?: string | null;
}

// Holding details (GET /holdings/{type}/{id})

export type HoldingMaster = FdIssuer | StockMaster | BondMaster | MfScheme | NpsScheme;

export interface HoldingDetailResponse<TItem extends HoldingRow = HoldingRow> {
  item: TItem;
  master: HoldingMaster | null;
}

// Net worth history (GET /networth/history)

export type NetWorthRange = "1m" | "6m" | "1y" | "all";

export interface NetWorthPoint {
  date: string;
  invested: number;
  current: number;
}

export interface DeletedHolding {
  type: AssetType;
  type_label: string;
  id: number;
  name: string;
  deleted_at: string;
  purge_on: string;
  days_left: number;
}

export interface NetWorthHistory {
  range: NetWorthRange;
  points: NetWorthPoint[];
  stocks_at_cost_before: string | null;
}

export interface AnalyticsAllocationHolding {
  id: number;
  name: string;
  value: number;
  percent: number;
}

export interface AnalyticsAllocationType {
  type: AssetType;
  label: string;
  value: number;
  percent: number;
  holdings: AnalyticsAllocationHolding[];
}

export interface AnalyticsAllocationClass {
  class: string;
  label: string;
  value: number;
  percent: number;
  types: AnalyticsAllocationType[];
}

export interface AnalyticsAllocationView {
  total: number;
  classes: AnalyticsAllocationClass[];
}

export interface AnalyticsAllocation {
  including_retirement: AnalyticsAllocationView;
  excluding_retirement: AnalyticsAllocationView;
  retirement_value: number;
  retirement_percent: number;
}

export interface AnalyticsMaturityRow {
  type: AssetType;
  id: number;
  name: string;
  maturity_date: string;
  amount: number;
  rate: number;
  days_left: number;
  approximate: boolean;
}

export interface AnalyticsMaturityWindow {
  until: string;
  total: number;
  rows: AnalyticsMaturityRow[];
}

export interface AnalyticsMaturedHolding {
  type: AssetType;
  id: number;
  name: string;
  maturity_date: string | null;
  amount: number | null;
  settled: boolean;
}

export interface AnalyticsComingUp {
  next_30_days: AnalyticsMaturityWindow;
  next_90_days: AnalyticsMaturityWindow;
  next_180_days: AnalyticsMaturityWindow;
  next_12_months: AnalyticsMaturityWindow;
  already_matured: { count: number; rows: AnalyticsMaturedHolding[] };
}

export interface AnalyticsHealthItem {
  type: AssetType;
  id: number;
  name: string;
}

export interface AnalyticsDataHealth {
  at_cost: { count: number; items: AnalyticsHealthItem[] };
  stale_balances: { count: number; items: (AnalyticsHealthItem & { as_of: string })[] };
  matured_open: { count: number; items: (AnalyticsHealthItem & { maturity_date: string | null })[] };
  latest: {
    stock_price: string | null;
    mf_nav: string | null;
    nps_nav: string | null;
    gold_rate: string | null;
  };
}

export interface AnalyticsTopHolding {
  type: AssetType;
  id: number;
  name: string;
  value: number;
  percent: number;
}

export interface AnalyticsRollupBar {
  key: string;
  label: string;
  value: number;
  percent: number;
  passive: boolean;
}

export interface AnalyticsRollup {
  key: string;
  label: string;
  total: number;
  bars: AnalyticsRollupBar[];
}

export interface AnalyticsConcentrationFlag {
  kind: "single_stock" | "amc";
  key: string;
  label: string;
  value: number;
  percent: number;
  threshold: number;
}

export interface AnalyticsConcentrationOthers {
  count: number;
  value: number;
  percent: number;
}

export interface AnalyticsConcentration {
  total: number;
  top_holdings: AnalyticsTopHolding[];
  others: AnalyticsConcentrationOthers;
  rollups: AnalyticsRollup[];
  flags: AnalyticsConcentrationFlag[];
}

export interface AnalyticsLiquidityBucket {
  key: string;
  label: string;
  amount: number;
  percent: number;
}

export interface AnalyticsLiquidity {
  total: number;
  buckets: AnalyticsLiquidityBucket[];
}

export interface AnalyticsBankHolding {
  type: AssetType;
  id: number;
  name: string;
  label: string | null;
  rate: number | null;
  maturity_date: string | null;
  payout: boolean;
  amount: number;
}

export interface AnalyticsBankRow {
  key: string;
  name: string;
  issuer_id: number | null;
  category: string | null;
  status: "insured" | "not_insured" | "sovereign" | "unknown";
  badges: string[];
  total: number;
  insured: number | null;
  excess: number | null;
  holdings: AnalyticsBankHolding[];
}

export interface AnalyticsBankSafety {
  limit: number;
  total_deposits: number;
  insured: number;
  uninsured_excess: number;
  unknown_amount: number;
  sovereign_amount: number;
  banks: AnalyticsBankRow[];
}

export interface AnalyticsOverview {
  as_of: string;
  allocation: AnalyticsAllocation;
  concentration: AnalyticsConcentration;
  liquidity: AnalyticsLiquidity;
  coming_up: AnalyticsComingUp;
  bank_safety: AnalyticsBankSafety;
  data_health: AnalyticsDataHealth;
}

export interface AnalyticsGrowthPeriod {
  key: string;
  label: string;
  start_date: string;
  end_date: string;
  start_value: number;
  end_value: number;
  new_money: number;
  growth: number;
  change: number;
  growth_pct: number | null;
}

export interface AnalyticsGrowthMonth {
  month: string;
  start_value: number;
  end_value: number;
  new_money: number;
  growth: number;
  change: number;
}

export interface AnalyticsGrowth {
  as_of: string;
  stocks_at_cost_before: string | null;
  periods: AnalyticsGrowthPeriod[];
  months: AnalyticsGrowthMonth[];
}

export type ReturnBasis = "transactions" | "purchase_date" | "instalments" | "mixed";

export interface ReturnGroup {
  key: string;
  label: string;
  holdings: number;
  invested: number;
  current: number;
  gain: number;
  return_pct: number | null;
  annualised: boolean;
  basis: ReturnBasis | null;
  since: string;
}

export interface RankedHolding {
  type: AssetType;
  id: number;
  name: string;
  return_pct: number;
  gain: number;
}

export interface ReferenceRate {
  type: "pf" | "nps";
  id: number;
  name: string;
  basis: "interest_rate" | "nav_cagr";
  rate_pct: number | null;
}

export interface ReturnsExcluded {
  at_cost: number;
  no_flows: number;
  other_without_invested: number;
}

export interface BenchmarkPair {
  your_pct: number | null;
  benchmark_pct: number | null;
  annualised: boolean;
}

export interface ReturnsBenchmark {
  label: string;
  scheme_name: string;
  nav_date: string | null;
  equity: BenchmarkPair | null;
  overall: BenchmarkPair | null;
  fd_rate: number | null;
  inflation_pct: number | null;
  inflation_period: string | null;
}

export interface AnalyticsReturns {
  as_of: string;
  overall: ReturnGroup | null;
  by_class: ReturnGroup[];
  by_type: ReturnGroup[];
  best: RankedHolding[];
  worst: RankedHolding[];
  rates: ReferenceRate[];
  excluded: ReturnsExcluded;
  benchmark?: ReturnsBenchmark | null;
}

export interface TaxFyOption {
  start_year: number;
  label: string;
  is_current: boolean;
}

export interface TaxPayment {
  date: string;
  gross: number;
  tds: number;
  net: number;
  paid: boolean;
}

export interface TaxHolding {
  id: number;
  type: "fd" | "rd" | "bond";
  name: string;
  subtitle?: string | null;
  interest_to_date: number;
  interest_projected: number;
  tds_estimate: number;
  payments?: TaxPayment[] | null;
}

export interface TaxFreeItem {
  kind: "ppf" | "epf" | "vpf" | "tax_free_bond";
  id: number;
  name: string;
  interest_to_date: number;
  interest_projected: number;
}

export type TaxTdsRule = "threshold" | "every_payment" | "none";

export interface TaxClassRow {
  type: "fd" | "rd" | "bond" | "savings";
  label: string;
  interest_to_date: number;
  interest_projected: number;
  tds_estimate: number;
  holdings_count: number;
}

export interface TaxPayer {
  key: string;
  name: string;
  kind: "bank" | "company" | "bond";
  tds_rule: TaxTdsRule;
  threshold: number | null;
  interest_to_date: number;
  interest_projected: number;
  crosses: boolean;
  tds_estimate: number;
  holdings: TaxHolding[];
}

export interface AnalyticsTax {
  fy: string;
  fy_start: string;
  fy_end: string;
  as_of: string;
  is_current: boolean;
  available_fys: TaxFyOption[];
  payers: TaxPayer[];
  by_class: TaxClassRow[];
  totals: { interest_to_date: number; interest_projected: number; tds_estimate: number };
  savings: { interest_estimate: number; accounts: number } | null;
  taxable: { interest_to_date: number; interest_projected: number };
  tax_free: {
    interest_to_date: number;
    interest_projected: number;
    items: TaxFreeItem[];
  };
  excluded: { bonds: number };
}

export interface BondPayment {
  date: string;
  /** "sale": a planned sale before the bond matures; gross = net = estimated principal. */
  kind: "coupon" | "redemption" | "sale";
  gross: number;
  tds: number;
  net: number;
  fy: string;
  paid: boolean;
  estimated_value?: boolean;
}

export interface BondFyRow {
  fy: string;
  coupons: number;
  gross: number;
  tds: number;
  net: number;
}

export interface BondScheduleBond {
  id: number;
  name: string;
  issuer: string | null;
  bond_type: BondType;
  coupon_rate: number | null;
  frequency: string | null;
  face_value: number | null;
  quantity: number;
  purchase_date: string;
  /** The holding's exit date: the planned sale date, else the bond's maturity. */
  maturity_date: string;
  /** A sale before maturity is planned. */
  planned_sale: boolean;
  /** The bond's own maturity date. */
  bond_maturity_date: string | null;
  tds_rate: number;
  estimated: boolean;
  payments: BondPayment[];
  next_payment: BondPayment | null;
  by_fy: BondFyRow[];
}

export interface BondSchedule {
  as_of: string;
  bonds: BondScheduleBond[];
  excluded: number;
}

// SIPs (GET/POST /sips, /holdings/mf/{id}/transactions)

export type SipStatus = "active" | "paused" | "stopped";

export interface Sip {
  id: number;
  mutual_fund_id: number | null;
  scheme_code: number;
  fund_name: string;
  platform: string;
  amount: number;
  day_of_month: number;
  start_date: string;
  end_date: string | null;
  status: SipStatus;
  /** Next due date, even when that instalment is skipped; null when paused or cancelled. */
  next_date: string | null;
  /** Upcoming instalment dates the user skipped. */
  skipped_dates: string[];
  instalments_added: number;
  invested_via_sip: number;
}

/** A SIP plus the API's outcome text for the operation. */
export type SipResult = Sip & { message: string; description: string };

export interface SipInput {
  scheme_code: number;
  platform: string;
  amount: number;
  day_of_month: number;
  start_date: string;
  include_past: boolean;
  mutual_fund_id: number | null;
}

export interface SipUpdateInput {
  amount: number;
  day_of_month: number;
  end_date: string | null;
}

/** The SIP summary on an MF holding row or detail item. */
export interface SipSummary {
  id: number;
  amount: number;
  day_of_month: number;
  status: SipStatus;
  next_date: string | null;
}

export interface MfTransaction {
  id: number;
  date: string;
  kind: "purchase" | "redemption";
  amount: number;
  units: number;
  nav: number | null;
  /** True when a SIP added this instalment. */
  sip: boolean;
  /** True when the user added this purchase with Buy More. */
  manual: boolean;
  /** True when the purchase can be undone now. */
  undoable: boolean;
}

export interface MfTransactionsResponse {
  items: MfTransaction[];
  total: number;
  page: number;
  page_size: number;
  page_count: number;
}
