from __future__ import annotations

import json
from pathlib import Path
import pandas as pd


def generate_crm_and_group_handoffs(
    data_dir: str = "data",
    briefs_dir: str = "briefs",
    dashboard_data_dir: str = "dashboard/web-data",
) -> dict[str, object]:
    in_path = Path(data_dir)
    out_path = Path(briefs_dir)
    dash_path = Path(dashboard_data_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    dash_path.mkdir(parents=True, exist_ok=True)

    block_df = pd.read_csv(in_path / "block_intelligence.csv")
    sup_df = pd.read_csv(in_path / "supporter_segments.csv")

    affected_blocks = block_df[block_df["is_away_change_affected"]]
    total_blind_spot_regulars = int(affected_blocks["consultation_blind_spot_gap"].sum())
    total_blind_spot_groups = int(affected_blocks["hidden_regular_companion_groups"].sum())
    roof_loss_blocks = affected_blocks[affected_blocks["relocation_loses_roof_cover"]][
        "block_id"
    ].tolist()

    relief_blocks = block_df[block_df["needs_portable_womens_relief"]]
    relief_candidates = (
        relief_blocks[["block_id", "stand", "ht_womens_est_wait_mins", "portable_unit_candidate"]]
        .to_dict(orient="records")
    )

    rival_one_offs = int(
        (sup_df["supporter_segment"] == "single_fixture_rival_free_basic").sum()
    )

    # Consent-gated supporter group handoff queue (only supporters with explicit consent_supporter_groups == True)
    consented = sup_df[sup_df["consent_supporter_groups"] == True].copy()
    consented["suggested_community_track"] = consented.apply(
        lambda r: (
            "women_and_accessibility_or_relief"
            if r["accessibility_or_weather_sensitive"]
            else "general_affiliated_supporter_groups"
        ),
        axis=1,
    )
    referral_cols = [
        "supporter_id",
        "membership_tier",
        "supporter_segment",
        "primary_block",
        "suggested_community_track",
        "consent_supporter_groups",
    ]
    consented_export = consented[referral_cols]
    consented_export.to_csv(out_path / "supporter_group_referrals_opted_in.csv", index=False)

    brief_payload = {
        "purpose": "CRM & Digital Manager Handoff Brief (Intelligence & Measurement Layer)",
        "data_disclaimer": "Synthetic demonstration dataset; no live club data.",
        "consultation_handoff": {
            "target_cohort": "Non-Season-Card Match-by-Match Regulars in Away-Affected Upper Blocks",
            "estimated_missed_supporters_if_season_card_only": total_blind_spot_regulars,
            "recurring_companion_groups_to_preserve": total_blind_spot_groups,
            "blocks_losing_roof_cover_under_proposal": roof_loss_blocks,
            "recommended_crm_input_action": (
                "Include 8+ match non-season-card regulars and linked companion groups in consultation "
                "outreach; capture preferences on roof cover, standing/sightlines, and companion seating."
            ),
            "measurement_guardrail": "Hold out 10% control cohort where feasible to measure response & satisfaction lift.",
        },
        "audience_hygiene_handoff": {
            "cohort": "Single-Fixture Free/Basic Rival Buyers (e.g., 1-match Arsenal fixture pattern)",
            "count": rival_one_offs,
            "recommended_crm_input_action": (
                "Down-weight in home-stand relocation consultations and avoid heavy home-loyalty journeys; "
                "keep fixture-relevant or general seasonal membership comms strictly consent-gated."
            ),
        },
        "facility_and_matchday_handoff": {
            "high_pressure_toilet_blocks": relief_candidates,
            "recommended_operations_and_crm_input": (
                "Share half-time women's cubicle pressure & portable unit candidates (adjacent gates/fan zone) "
                "with matchday operations; use CRM opt-ins only for relevant matchday/group updates."
            ),
        },
        "supporter_group_referrals": {
            "strictly_consent_gated": True,
            "opted_in_records_exported": int(len(consented_export)),
            "export_file": str(out_path / "supporter_group_referrals_opted_in.csv"),
        },
    }

    with open(out_path / "crm_activation_brief.json", "w", encoding="utf-8") as f:
        json.dump(brief_payload, f, indent=2)

    with open(dash_path / "crm_activation_brief.json", "w", encoding="utf-8") as f:
        json.dump(brief_payload, f, indent=2)

    md_lines = [
        "# CRM & Digital Manager Handoff Brief (Synthetic Demo)",
        "",
        "## 1. Consultation Reach & Relocation Risk",
        f"- **Missed non-season-card regulars (8+ matches in affected blocks):** {total_blind_spot_regulars}",
        f"- **Recurring companion groups in affected blocks:** {total_blind_spot_groups}",
        f"- **Blocks losing roof cover under lower-tier relocation:** {', '.join(roof_loss_blocks) or 'None'}",
        "",
        "## 2. Audience Hygiene (Single-Fixture Rival Buyers)",
        f"- **Identified single-fixture basic rival buyers:** {rival_one_offs}",
        "- **Guidance:** Separate from core home-stand consultation weighting and home-loyalty journeys.",
        "",
        "## 3. Half-Time Women's Cubicle Pressure & Portable Relief Candidates",
    ]
    for item in relief_candidates:
        md_lines.append(
            f"- **{item['block_id']} ({item['stand']})**: Est. wait ~{item['ht_womens_est_wait_mins']} mins "
            f"-> Candidate: *{item['portable_unit_candidate']}*"
        )
    md_lines.extend(
        [
            "",
            "## 4. Consent-Gated Supporter Group Referrals",
            f"- **Opted-in supporter records exported:** {len(consented_export)} "
            f"(only where `consent_supporter_groups == True`)",
        ]
    )

    md_text = "\n".join(md_lines) + "\n"
    with open(out_path / "crm_activation_brief.md", "w", encoding="utf-8") as f:
        f.write(md_text)

    return {
        "brief": brief_payload,
        "consented_referrals": consented_export,
    }


if __name__ == "__main__":
    res = generate_crm_and_group_handoffs()
    print(f"Exported {len(res['consented_referrals'])} consented supporter-group referral rows.")