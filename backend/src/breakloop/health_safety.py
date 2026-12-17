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
}
