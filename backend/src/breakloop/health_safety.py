"""Responsible health and AI guardrails enforced across BreakLoop backend modules."""

NON_CLINICAL_NOTICE = (
    "BreakLoop provides evidence-informed smoking cessation coaching and wellness "
    "tracking. It does not diagnose nicotine dependence, cure addiction, prescribe "
    "medications, or clinically predict relapse."
)

WEARABLE_SIGNAL_LIMITATION = (
    "Smartwatch heart rate, HRV, sleep, and step signals reflect general physiological "
    "arousal or activity. They are never direct evidence of nicotine cravings."
)

SAFETY_GUARDRAILS = {
    "no_clinical_diagnosis": True,
    "no_medication_prescriptions": True,
    "wearable_is_contextual_only": True,
    "explicit_consent_required_for_support": True,
    "recommendation_not_clinically_validated": True,
}

RECOMMENDATION_LIMITATION_NOTICE = (
    "Activity rankings use an interpretable weighted heuristic based on your trigger, "
    "craving intensity, and feedback history. This ranking is not clinically validated."
)

VULNERABILITY_LIMITATION_NOTICE = (
    "BreakLoop's experimental vulnerability score is an explainable heuristic combining "
    "self-reported context and optional physiological signals. It is not a clinical "
    "relapse probability, cannot diagnose cravings from heart rate alone, and does not "
    "evaluate cardiovascular health."
)
