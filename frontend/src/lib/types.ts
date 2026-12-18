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

export type CravingSessionStatus = "active" | "completed" | "cancelled";

export type InterventionAttemptStatus =
  | "started"
  | "completed"
  | "skipped"
  | "cancelled";

export type HelpfulnessRating = "helped" | "somewhat" | "did_not_help";

export interface ScoreBreakdown {
  trigger_fit: number;
  intensity_fit: number;
  preference_fit: number;
  feedback_helpfulness: number;
  intensity_reduction: number;
  recency_adjustment: number;
  exploration_bonus: number;
}

export interface RankedIntervention {
  intervention_id: string;
  title: string;
  category: string;
  short_description: string;
  default_duration_seconds: number;
  evidence_basis: string;
  score: number;
  score_breakdown: ScoreBreakdown;
  reasons: string[];
  previous_attempts: number;
}

export interface RecommendationBundle {
  cold_start: boolean;
  total_historical_attempts: number;
  recommendations: RankedIntervention[];
  algorithm: string;
  is_clinically_validated: boolean;
  notice: string;
}

export interface CravingSession {
  user_id: string;
  session_id: string;
  session_key: string;
  initial_intensity: number;
  current_intensity: number;
  trigger: string;
  mood: string;
  notes: string;
  started_at: string;
  session_context: {
    source_module: string;
    event_context: string | null;
    wearable_suggestion_id: string | null;
    preferred_categories: string[];
  };
  status: CravingSessionStatus;
  smoked: boolean | null;
  linked_checkin_id: string | null;
  updated_at: string;
}

export interface InterventionFeedbackRecord {
  idempotency_key: string;
  post_intensity: number;
  helped: HelpfulnessRating;
  smoked: boolean;
  would_use_again: boolean;
  needs_additional_support: boolean;
  submitted_at: string;
}

export interface InterventionAttempt {
  user_id: string;
  attempt_id: string;
  attempt_key: string;
  session_id: string;
  intervention_id: string;
  category: string;
  title: string;
  status: InterventionAttemptStatus;
  duration_seconds: number;
  pre_intensity: number;
  trigger: string;
  started_at: string;
  updated_at: string;
  feedback: InterventionFeedbackRecord | null;
}

export interface SupportCircleHandoffStatus {
  user_id: string;
  session_id: string | null;
  delivered: boolean;
  backend_implemented: boolean;
  status: string;
  message: string;
  evaluated_at: string;
}

export interface CravingAnalytics {
  total_sessions: number;
  completed_sessions: number;
  cravings_managed_without_smoking: number;
  slips_reported: number;
  avg_craving_intensity: number | null;
  before_after_intensity: {
    sample_count: number;
    avg_before: number | null;
    avg_after: number | null;
    avg_delta: number | null;
  };
  total_attempts: number;
  completed_attempts: number;
  intervention_completion_rate: number | null;
  top_triggers: Array<{
    trigger: string;
    count: number;
    avg_intensity: number;
  }>;
  cravings_by_time_of_day: Array<{
    bucket: string;
    count: number;
    avg_intensity: number;
  }>;
  most_helpful_interventions: Array<{
    intervention_id: string;
    title: string;
    attempts: number;
    completed: number;
    feedback_count: number;
    helped_count: number;
    helpful_rate: number | null;
    avg_intensity_delta: number | null;
  }>;
  data_sufficiency: {
    has_sufficient_sessions: boolean;
    minimum_recommended: number;
    message: string;
  };
  notice: string;
}
