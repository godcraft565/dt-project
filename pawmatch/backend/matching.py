"""Transparent, rule-based lifestyle match (Part B). No AI or machine learning.

Each factor scores 0 to 1 and is weighted to make 100 points.
A critical mismatch (housing, or too little time for the pet's care) caps the
score at CRITICAL_CAP, so a high total can never hide an important problem.
The result is guidance only. Shelters make the final adoption decision.
"""

LEVELS = {"low": 0, "medium": 1, "high": 2}
EXPERIENCE = {"none": 0, "first_time": 0, "some": 1, "experienced": 2}
WEIGHTS = {"housing": 25, "time_activity": 25, "budget": 15, "experience": 15, "species_size": 20}
CRITICAL_CAP = 40


def compute_match(profile: dict, pet: dict) -> dict:
    name = pet["name"]
    reasons, concerns, scores = [], [], {}
    critical = False

    # Housing: pets that need a yard are a critical mismatch without one.
    home_ok = profile["home_type"] == "house" or profile["outdoor_access"]
    if pet["housing_needs"] == "house_or_yard" and not home_ok:
        scores["housing"] = 0.0
        critical = True
        concerns.append(f"{name} does best with a house or outdoor space, and your home doesn't have one.")
    else:
        scores["housing"] = 1.0
        reasons.append("Your home suits this pet's space needs.")

    # Time and activity: half activity match, half available care time.
    gap = abs(LEVELS[profile["activity_preference"]] - LEVELS[pet["activity_level"]])
    activity = 1 - 0.5 * gap
    needed, have = pet["hours_needed_per_day"], profile["hours_per_day"]
    if have >= needed:
        time = 1.0
    elif have >= needed - 1:
        time = 0.5
        concerns.append(f"{name} needs about {needed} hours of care and exercise a day; you have {have}.")
    else:
        time = 0.0
        critical = True
        concerns.append(f"{name} needs about {needed} hours of care and exercise a day, well above the {have} you have.")
    scores["time_activity"] = (activity + time) / 2
    if gap == 0:
        reasons.append("Your activity preference matches this pet.")
    elif activity <= 0.5:
        concerns.append("This pet's activity level differs from your preference.")

    # Budget: compare your band with the pet's typical care-cost band.
    diff = LEVELS[profile["budget_level"]] - LEVELS[pet["care_cost_level"]]
    scores["budget"] = 1.0 if diff >= 0 else 0.5 if diff == -1 else 0.0
    if diff >= 0:
        reasons.append("Your care budget covers this pet's typical costs.")
    else:
        concerns.append("Typical care costs for this pet are higher than your budget range.")

    # Experience: enough experience for what the pet needs.
    need_exp, have_exp = EXPERIENCE[pet["experience_needed"]], EXPERIENCE[profile["experience"]]
    if have_exp >= need_exp:
        scores["experience"] = 1.0
        if need_exp > 0:
            reasons.append("Your experience fits what this pet needs.")
    else:
        scores["experience"] = 0.3
        concerns.append("This pet benefits from more experience with animals than you have listed.")

    # Species and size preferences (an empty size list means any size).
    species_ok = profile["preferred_species"] in ("any", pet["species"])
    size_ok = not profile["preferred_sizes"] or pet["size"] in profile["preferred_sizes"]
    scores["species_size"] = 0.5 * species_ok + 0.5 * size_ok
    if species_ok and size_ok:
        reasons.append("Matches your species and size preferences.")
    if not species_ok:
        concerns.append(f"{name} is a {pet['species']}, which isn't your preferred animal.")
    if not size_ok:
        concerns.append(f"{name} is {pet['size']}, outside your preferred sizes.")

    total = sum(WEIGHTS[k] * scores[k] for k in WEIGHTS)
    score = round(total)
    if critical:
        score = min(score, CRITICAL_CAP)
        label = "Important mismatch"
    elif score >= 75:
        label = "Strong fit"
    elif score >= 55:
        label = "Good fit"
    else:
        label = "Possible concerns"

    return {
        "score": score,
        "label": label,
        "critical": critical,
        "breakdown": {k: round(scores[k] * 100) for k in WEIGHTS},
        "weights": WEIGHTS,
        "reasons": reasons,
        "concerns": concerns,
        "disclaimer": "Illustrative lifestyle match. This is guidance, not a guarantee. The shelter makes the final adoption decision.",
    }
