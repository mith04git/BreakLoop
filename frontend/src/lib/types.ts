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
  request_id?: string | null;
  delivered: boolean;
  is_simulated?: boolean;
  backend_implemented: boolean;
  status: string;
  message: string;
  request?: SupportRequestRecord | null;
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

export type DataProvenance =
  | "real_health_connect"
  | "manual_entry"
  | "simulated_dev";

export type SignalQualityStatus =
  | "valid"
  | "stale"
  | "missing"
  | "exercise_confounded";

export interface SensorRecord {
  user_id: string;
  record_id: string;
  signal_key: string;
  source_record_id: string | null;
  recorded_at: string;
  heart_rate_bpm: number | null;
  steps: number | null;
  sleep_minutes: number | null;
  in_exercise: boolean;
  exercise_label: string | null;
  source_app: string;
  provenance: DataProvenance;
  is_medical_reading: boolean;
  ingested_at: string;
}

export interface WearablePreferences {
  user_id: string;
  preferred_source: DataProvenance;
  auto_checkin_prompts_enabled: boolean;
  cooldown_minutes: number;
  stale_threshold_minutes: number;
  device_label: string;
  last_sync_at: string | null;
  last_sync_source: DataProvenance | null;
  last_sync_status: string;
  updated_at: string | null;
}

export interface PhysiologicalBaseline {
  baseline_ready: boolean;
  cold_start: boolean;
  min_samples_required: number;
  resting_sample_count: number;
  exercise_hr_excluded_count: number;
  simulated_excluded_count: number;
  includes_simulated_data: boolean;
  rolling_median_hr: number | null;
  mad_hr: number | null;
  effective_scale_bpm: number | null;
  zero_mad_fallback: boolean;
  latest_hr_bpm: number | null;
  latest_hr_at: string | null;
  minutes_since_last_hr: number | null;
  signal_quality: SignalQualityStatus;
  robust_z_score: number | null;
  is_physiological_anomaly: boolean;
  latest_sleep_minutes: number | null;
  steps_last_24h: number;
  status_message: string;
  limitation_notice: string;
}

export interface ContributingFactor {
  factor: string;
  label: string;
  weight: number;
  normalized_value: number;
  contribution_points: number;
  explanation: string;
}

export interface VulnerabilityAssessment {
  experimental_score: number;
  level: "low" | "moderate" | "elevated";
  is_clinical_relapse_prediction: boolean;
  can_diagnose_craving: boolean;
  auto_contact_triggered: boolean;
  data_completeness: {
    percentage: number;
    label: "limited" | "partial" | "good";
    active_factors: number;
    total_possible_factors: number;
  };
  signal_freshness: SignalQualityStatus;
  baseline_summary: PhysiologicalBaseline;
  contributing_factors: ContributingFactor[];
  excluded_factors: string[];
  human_explanation: string;
  suggested_next_action: string;
  suggested_next_action_text: string;
  suggest_checkin: boolean;
  checkin_prefill: {
    trigger: string;
    estimated_intensity: number;
    mood: string;
    event_context: string | null;
  };
  cooldown: {
    in_cooldown: boolean;
    cooldown_until: string | null;
    reason: string | null;
  };
  notice: string;
}

export interface VulnerabilityHistoryItem {
  assessment_id: string;
  evaluated_at: string;
  includes_simulated: boolean;
  experimental_score: number;
  level: "low" | "moderate" | "elevated";
  signal_freshness: SignalQualityStatus;
  human_explanation: string;
  suggest_checkin: boolean;
  prompt_outcome: "confirmed" | "dismissed" | null;
  prompt_feedback_at: string | null;
  dismiss_reason: string | null;
}

export type SimulationScenarioId =
  | "normal_routine"
  | "exercise_elevation"
  | "festive_trigger"
  | "stale_or_missing"
  | "elevated_confirmed_craving"
  | "dismissed_cooldown";

export interface SimulationResult {
  is_simulation: boolean;
  contaminated_real_baseline: boolean;
  scenario_id: SimulationScenarioId;
  scenario_title: string;
  assessment: VulnerabilityAssessment;
}

export interface SensorRecordInput {
  source_record_id?: string | null;
  recorded_at: string;
  heart_rate_bpm?: number | null;
  steps?: number | null;
  sleep_minutes?: number | null;
  in_exercise: boolean;
  exercise_label?: string | null;
  source_app: string;
  provenance: DataProvenance;
}

export interface StreamVulnerabilityResponse {
  is_simulation: boolean;
  is_physical_smartwatch: boolean;
  contaminated_real_records: boolean;
  assessment: VulnerabilityAssessment;
  craving_rescue?: {
    open_craving_rescue: boolean;
    prefill: {
      trigger: string;
      estimated_intensity: number;
      mood: string;
      event_context: string | null;
    };
    recommendation_bundle: RecommendationBundle;
  };
  support_handoff?: SupportCircleHandoffStatus;
}

export type ContactRole = "primary" | "backup";

export type ContactInvitationStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "revoked";

export type SupportRequestStatus =
  | "requested"
  | "queued"
  | "sent"
  | "acknowledged"
  | "resolved"
  | "cancelled"
  | "expired"
  | "failed";

export interface NotificationDeliveryInfo {
  provider: string;
  delivery_status: string;
  is_simulated: boolean;
  message_id: string | null;
  error_message: string | null;
  sent_at: string;
  ambiguous_failure?: boolean;
}

export interface TrustedContact {
  user_id: string;
  contact_id: string;
  inviter_name: string;
  name: string;
  relationship: string;
  email: string;
  role: ContactRole;
  invitation_status: ContactInvitationStatus;
  notify_on_explicit_request: boolean;
  share_trigger_context: boolean;
  share_user_phone: boolean;
  user_phone: string | null;
  invite_expires_at: string;
  last_delivery?: NotificationDeliveryInfo;
  created_at: string;
  updated_at: string;
}

export interface SupportRequestRecord {
  user_id: string;
  request_id: string;
  intervention_id: string;
  idempotency_key: string;
  craving_session_id: string | null;
  user_name: string;
  trigger_summary: string;
  user_note: string;
  shared_user_phone: string | null;
  status: SupportRequestStatus;
  version: number;
  retry_count: number;
  retry_eligible?: boolean;
  escalated_to_backup: boolean;
  active_contact_id?: string;
  active_contact_name?: string;
  active_contact_role?: ContactRole;
  last_delivery?: NotificationDeliveryInfo;
  expires_at: string;
  created_at: string;
  updated_at: string;
  interaction_feedback?: {
    helped: boolean;
    conversation_quality: number;
    note: string;
    submitted_at: string;
  } | null;
}

export interface SupportEventRecord {
  event_id: string;
  request_id: string | null;
  event_type: string;
  detail: string;
  created_at: string;
}

export interface SimulatedOutboxEmail {
  message_id: string;
  recipient_email: string;
  recipient_name: string;
  subject: string;
  body_text: string;
  category: string;
  action_url: string | null;
  provider: string;
  delivery_status: string;
  is_simulated: boolean;
  created_at: string;
}

export interface PrivacySettings {
  owner_user_id: string;
  wearable_sync_enabled: boolean;
  support_circle_enabled: boolean;
  allow_backup_escalation: boolean;
  share_trigger_context_default: boolean;
  share_user_phone_default: boolean;
  user_phone: string | null;
  support_cooldown_minutes: number;
  request_expiry_minutes: number;
  escalation_timeout_minutes: number;
  updated_at: string | null;
}

export type RecoveryHistoryDeleteScope =
  | "sensor_records"
  | "craving_sessions"
  | "vulnerability_history"
  | "support_history"
  | "festive_events"
  | "all_recovery_data";

export interface PartnerInviteView {
  contact_id: string;
  inviter_name: string;
  contact_name: string;
  relationship: string;
  role: ContactRole;
  expires_at: string;
}

export interface PartnerRequestView {
  request_id: string;
  user_name: string;
  contact_name: string;
  status: SupportRequestStatus;
  token_type: "response" | "completion";
  trigger_summary: string | null;
  user_note: string | null;
  shared_user_phone: string | null;
  expires_at: string;
}

export interface SyntheticBenchmarkResult {
  is_clinical_validation: boolean;
  dataset_type: string;
  total_scenarios: number;
  naive_threshold_hr_gt_95: {
    accuracy: number;
    false_positives: number;
    false_negatives: number;
  };
  breakloop_explainable_engine: {
    accuracy: number;
    false_positives: number;
    false_negatives: number;
  };
  scenarios: Array<{
    scenario: string;
    expected_alert: boolean;
    naive_hr_gt_95_alert: boolean;
    breakloop_alert: boolean;
    breakloop_score: number;
  }>;
}

export type FestiveEventType =
  | "christmas_party"
  | "new_year_celebration"
  | "winter_wedding"
  | "custom";

export type FestiveEventStatus = "scheduled" | "active" | "completed" | "cancelled";

export type FestiveCheckInPhase = "pre_event" | "during_event" | "post_event";

export type FestiveCheckInStatus =
  | "pending"
  | "suggested"
  | "acknowledged"
  | "missed"
  | "cancelled"
  | "skipped_cooldown";

export interface FestiveCheckInSlot {
  checkin_id: string;
  slot_key: string;
  phase: FestiveCheckInPhase;
  scheduled_for_utc: string;
  scheduled_for_local: string;
  prompt: string;
  status: FestiveCheckInStatus;
  processed_at: string | null;
  acknowledged_at: string | null;
  mood: string | null;
  stress_level: number | null;
  experiencing_craving: boolean | null;
  notification_status: string | null;
  vulnerability_score?: number;
  vulnerability_explanation?: string;
}

export interface FestivePreparationPlan {
  has_sufficient_history: boolean;
  history_summary: string;
  historical_triggers: Array<{ trigger: string; occurrences: number }>;
  reasons_for_quitting: string[];
  has_quit_plan: boolean;
  if_then_strategies: Array<{
    source: string;
    if_trigger: string;
    then_action: string;
  }>;
  social_pressure_scripts: string[];
  recommended_activities: RankedIntervention[];
  ranking_notice?: string;
  support_partner_prep: {
    partner_configured: boolean;
    contact_id: string | null;
    contact_name: string | null;
    relationship: string | null;
    accepted_contacts_available: number;
    guidance: string;
    consent_rule: string;
  };
}

export interface FestiveReflectionRecord {
  submitted_at: string;
  cravings_experienced_count: number;
  smoked_during_event: boolean;
  cigarettes_smoked: number;
  helpful_interventions: string[];
  support_partner_helped: boolean | null;
  newly_identified_triggers: string[];
  incorporate_triggers_into_plan: boolean;
  reflection_notes: string;
  quit_plan_updated: boolean;
  compassionate_summary: string;
}

export interface FestiveEventRecord {
  user_id: string;
  event_id: string;
  title: string;
  event_type: FestiveEventType;
  timezone: string;
  starts_at: string;
  ends_at: string;
  starts_at_local: string;
  ends_at_local: string;
  location_label: string;
  expected_triggers: string[];
  preferred_categories: string[];
  support_contact_id: string | null;
  checkin_frequency_minutes: number;
  pre_event_lead_minutes: number;
  post_event_delay_minutes: number;
  notify_via_email: boolean;
  notes: string;
  status: FestiveEventStatus;
  runtime_phase: string;
  checkins: FestiveCheckInSlot[];
  reflection: FestiveReflectionRecord | null;
  preparation_plan?: FestivePreparationPlan;
  created_at: string;
  updated_at: string;
}

export interface NYEDemoStep {
  step: number;
  title: string;
  status: string;
  detail: Record<string, unknown>;
}

export interface NYEDemoResponse {
  demo_mode: boolean;
  isolated_from_user_id: string;
  synthetic_sensor_notice: string;
  steps: NYEDemoStep[];
  catalog_count: number;
}
