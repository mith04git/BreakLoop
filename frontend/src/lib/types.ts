export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export type QuitStrategy = "cold_turkey" | "gradual_taper";

export type CheckInType = "craving_resisted" | "smoked";

export type TimeToFirstCigarette =
  | "within_5"
  | "6_to_30"
  | "31_to_60"
  | "after_60";

export type MostDifficultCigarette = "first_morning" | "any_other";

export type DependenceBand =
  | "low"
  | "low_to_moderate"
  | "moderate"
  | "high";

export interface FagerstromResponses {
  time_to_first_cigarette: TimeToFirstCigarette;
  difficult_in_forbidden_places: boolean;
  most_difficult_cigarette: MostDifficultCigarette;
  more_in_first_hours: boolean;
  smoke_when_ill_in_bed: boolean;
}

export interface DependenceReflectionResult {
  is_clinical_diagnosis: boolean;
  score: number;
  max_score: number;
  band: DependenceBand;
  summary: string;
  notice: string;
}

export interface IfThenRule {
  trigger: string;
  action: string;
}

export interface FinancialProjections {
  cost_per_cigarette: number;
  daily_cost: number;
  weekly_cost: number;
  monthly_cost: number;
  yearly_cost: number;
}

export interface UserProfile {
  user_id: string;
  email: string;
  display_name: string;
  years_smoked: number;
  cigarettes_per_day: number;
  pack_size: number;
  pack_cost: number;
  currency: CurrencyCode;
  past_quit_attempts: number;
  fagerstrom: FagerstromResponses;
  dependence_reflection: DependenceReflectionResult;
  onboarding_completed: boolean;
  updated_at: string;
}

export interface QuitPlan {
  user_id: string;
  quit_strategy: QuitStrategy;
  quit_date: string;
  baseline_cpd: number;
  pack_size: number;
  pack_cost: number;
  currency: CurrencyCode;
  target_cpd: number;
  primary_triggers: string[];
  motivations: string[];
  if_then_rules: IfThenRule[];
  active_streak_started_at: string;
  setback_count: number;
  updated_at: string;
}

export interface CheckInRecord {
  user_id: string;
  checkin_id: string;
  checkin_key: string;
  checkin_type: CheckInType;
  intensity: number;
  trigger: string;
  mood: string;
  note: string;
  occurred_at: string;
  provenance: string;
  created_at: string;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  resisted: number;
  slipped: number;
  avg_intensity: number;
}

export interface DashboardSummary {
  has_quit_plan: boolean;
  profile: UserProfile | null;
  active_plan: QuitPlan | null;
  streak_days: number;
  streak_hours: number;
  cigarettes_avoided: number;
  money_saved: number;
  currency: CurrencyCode;
  total_resisted: number;
  total_slips: number;
  avg_craving_intensity: number | null;
  daily_series: DailyTrendPoint[];
  recent_checkins: CheckInRecord[];
  projections: FinancialProjections | null;
  notice: string;
}

export interface AuthSession {
  accessToken: string;
  userId: string;
  email: string;
  displayName: string;
  provider: "cognito" | "local_dev";
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface OnboardingPayload {
  display_name: string;
  years_smoked: number;
  cigarettes_per_day: number;
  pack_size: number;
  pack_cost: number;
  currency: CurrencyCode;
  past_quit_attempts: number;
  fagerstrom: FagerstromResponses;
  primary_triggers: string[];
  motivations: string[];
  quit_strategy: QuitStrategy;
  quit_date: string;
  target_cpd: number;
}

export interface OnboardingResponse {
  onboarded: boolean;
  profile: UserProfile | null;
  dependence_reflection?: DependenceReflectionResult;
  quit_plan: QuitPlan | null;
  projections?: FinancialProjections;
  notice: string;
}
