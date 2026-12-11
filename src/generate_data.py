from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd


def generate_synthetic_data(
    output_dir: str = "data",
    dashboard_data_dir: str = "dashboard/data",
    n_supporters: int = 4500,
    seed: int = 42,
) -> dict[str, pd.DataFrame]:
    rng = np.random.default_rng(seed)
    out_path = Path(output_dir)
    dash_path = Path(dashboard_data_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    dash_path.mkdir(parents=True, exist_ok=True)

    # 1. Full 4-stand stadium layout with North River Stand (NR-) as primary consultation & facility focus
    blocks_records = [
        # --- NORTH RIVER STAND ---
        {
            "block_id": "NR-U1",
            "stand": "North River Stand",
            "tier_level": "Upper",
            "is_away_change_affected": True,
            "proposed_relocation_block": "NR-L3",
            "capacity": 180,
            "roof_covered": True,
            "safe_standing": True,
            "front_row_unobstructed": True,
            "steward_line_obstruction_risk": "Low",
            "goal_netting_sightline_issue": False,
            "concourse_womens_cubicles": 6,
            "concourse_mens_cubicles": 8,
            "concourse_accessible_cubicles": 1,
            "womens_cubicle_out_of_service_prob": 2 / 6,
            "nearby_gate": "Gate 4",
            "fan_zone_access": "Moderate (3 min walk)",
            "portable_unit_candidate": "Carpark Gate 4",
        },
        {
            "block_id": "NR-U2",
            "stand": "North River Stand",
            "tier_level": "Upper",
            "is_away_change_affected": True,
            "proposed_relocation_block": "NR-L4",
            "capacity": 200,
            "roof_covered": True,
            "safe_standing": True,
            "front_row_unobstructed": True,
            "steward_line_obstruction_risk": "Low",
            "goal_netting_sightline_issue": False,
            "concourse_womens_cubicles": 6,
            "concourse_mens_cubicles": 8,
            "concourse_accessible_cubicles": 1,
            "womens_cubicle_out_of_service_prob": 2 / 6,
            "nearby_gate": "Gate 4",
            "fan_zone_access": "Moderate (3 min walk)",
            "portable_unit_candidate": "Carpark Gate 4",
        },
        {
            "block_id": "NR-V1",
            "stand": "North River Stand",
            "tier_level": "Upper",
            "is_away_change_affected": True,
            "proposed_relocation_block": "NR-L4",
            "capacity": 160,
            "roof_covered": True,
            "safe_standing": True,
            "front_row_unobstructed": True,
            "steward_line_obstruction_risk": "Low",
            "goal_netting_sightline_issue": True,
            "concourse_womens_cubicles": 6,
            "concourse_mens_cubicles": 7,
            "concourse_accessible_cubicles": 1,
            "womens_cubicle_out_of_service_prob": 2 / 6,
            "nearby_gate": "Gate 5",
            "fan_zone_access": "Close (2 min walk)",
            "portable_unit_candidate": "Carpark Gate 5",
        },
        {
            "block_id": "NR-L3",
            "stand": "North River Stand",
            "tier_level": "Lower",
            "is_away_change_affected": True,
            "proposed_relocation_block": None,
            "capacity": 230,
            "roof_covered": False,
            "safe_standing": False,
            "front_row_unobstructed": False,
            "steward_line_obstruction_risk": "High",
            "goal_netting_sightline_issue": True,
            "concourse_womens_cubicles": 6,
            "concourse_mens_cubicles": 9,
            "concourse_accessible_cubicles": 1,
            "womens_cubicle_out_of_service_prob": 1 / 6,
            "nearby_gate": "Gate 4",
            "fan_zone_access": "Close (2 min walk)",
            "portable_unit_candidate": "Carpark Gate 4",
        },
        {
            "block_id": "NR-L4",
            "stand": "North River Stand",
            "tier_level": "Lower",
            "is_away_change_affected": True,
            "proposed_relocation_block": None,
            "capacity": 230,
            "roof_covered": False,
            "safe_standing": False,
            "front_row_unobstructed": False,
            "steward_line_obstruction_risk": "High",
            "goal_netting_sightline_issue": True,
            "concourse_womens_cubicles": 6,
            "concourse_mens_cubicles": 9,
            "concourse_accessible_cubicles": 1,
            "womens_cubicle_out_of_service_prob": 1 / 6,
            "nearby_gate": "Gate 5",
            "fan_zone_access": "Close (2 min walk)",
            "portable_unit_candidate": "Carpark Gate 5",
        },
        # --- WEST STAND ---
        {
            "block_id": "WS-C2",
            "stand": "West Stand",
            "tier_level": "Lower",
            "is_away_change_affected": False,
            "proposed_relocation_block": None,
            "capacity": 2000,
            "roof_covered": True,
            "safe_standing": False,
            "front_row_unobstructed": False,
            "steward_line_obstruction_risk": "Medium",
            "goal_netting_sightline_issue": False,
            "concourse_womens_cubicles": 12,
            "concourse_mens_cubicles": 14,
            "concourse_accessible_cubicles": 3,
            "womens_cubicle_out_of_service_prob": 0.08,
            "nearby_gate": "Gate 1",
            "fan_zone_access": "Direct",
            "portable_unit_candidate": "None Required",
        },
        # --- EAST STAND ---
        {
            "block_id": "ES-B4",
            "stand": "East Stand",
            "tier_level": "Lower",
            "is_away_change_affected": False,
            "proposed_relocation_block": None,
            "capacity": 2000,
            "roof_covered": True,
            "safe_standing": False,
            "front_row_unobstructed": False,
            "steward_line_obstruction_risk": "Medium",
            "goal_netting_sightline_issue": False,
            "concourse_womens_cubicles": 10,
            "concourse_mens_cubicles": 12,
            "concourse_accessible_cubicles": 2,
            "womens_cubicle_out_of_service_prob": 0.10,
            "nearby_gate": "Gate 7",
            "fan_zone_access": "Moderate (4 min walk)",
            "portable_unit_candidate": "Gate 7 Concourse Courtyard",
        },
        # --- SOUTH STAND ---
        {
            "block_id": "SS-D1",
            "stand": "South Stand",
            "tier_level": "Upper",
            "is_away_change_affected": False,
            "proposed_relocation_block": None,
            "capacity": 1000,
            "roof_covered": True,
            "safe_standing": False,
            "front_row_unobstructed": True,
            "steward_line_obstruction_risk": "Low",
            "goal_netting_sightline_issue": False,
            "concourse_womens_cubicles": 8,
            "concourse_mens_cubicles": 10,
            "concourse_accessible_cubicles": 2,
            "womens_cubicle_out_of_service_prob": 0.12,
            "nearby_gate": "Gate 9",
            "fan_zone_access": "Distant (7 min walk)",
            "portable_unit_candidate": "None Required",
        },
    ]
    blocks_df = pd.DataFrame(blocks_records)

    # 2. Fixtures across the season
    fixtures_df = pd.DataFrame(
        [
            {"fixture_id": f"FX-{i+1:02d}", "opponent": opp, "is_high_demand_rival": rival}
            for i, (opp, rival) in enumerate(
                [
                    ("Leeds United", False),
                    ("Brighton", False),
                    ("Wolves", False),
                    ("Arsenal", True),
                    ("Bournemouth", False),
                    ("Fulham", False),
                    ("Crystal Palace", False),
                    ("Newcastle", True),
                    ("Brentford", False),
                    ("West Ham", False),
                    ("Aston Villa", True),
                    ("Everton", False),
                ]
            )
        ]
    )

    # 3. Supporters table (basic, core, pro, plus, junior, international, season_card)
    tiers = ["season_card", "pro", "plus", "core", "basic", "junior", "international"]
    tier_probs = [0.24, 0.12, 0.16, 0.20, 0.16, 0.07, 0.05]
    membership_tiers = rng.choice(tiers, size=n_supporters, p=np.asarray(tier_probs, dtype=float) / np.sum(tier_probs, dtype=float))

    def _p(vals):
        arr = np.asarray(vals, dtype=float)
        return arr / arr.sum()

    archetypes = []
    for t in membership_tiers:
        if t == "season_card":
            archetypes.append("season_holder")
        elif t == "international":
            archetypes.append("international_remote")
        elif t == "junior":
            archetypes.append("junior_accompanied")
        elif t in ("pro", "plus"):
            archetypes.append(
                rng.choice(["match_by_match_regular", "home_occasional"], p=_p([0.42, 0.58]))
            )
        elif t == "core":
            archetypes.append(
                rng.choice(["match_by_match_regular", "home_occasional"], p=_p([0.22, 0.78]))
            )
        else:  # basic
            archetypes.append(
                rng.choice(
                    ["single_fixture_rival_buyer", "home_occasional", "match_by_match_regular"],
                    p=_p([0.45, 0.45, 0.10]),
                )
            )

    profile_labels = rng.choice(
        ["female", "male", "non_binary_or_other", "prefer_not_to_say"],
        size=n_supporters,
        p=_p([0.28, 0.62, 0.03, 0.07]),
    )
    womens_facility_sim = rng.choice(
        [True, False],
        size=n_supporters,
        p=_p([0.28, 0.72]),
    )

    supporters_df = pd.DataFrame(
        {
            "supporter_id": [f"SUP-{i+1:05d}" for i in range(n_supporters)],
            "membership_tier": membership_tiers,
            "archetype": archetypes,
            "profile_sex_or_gender_label": profile_labels,
            "estimated_womens_facility_user": womens_facility_sim,
            "local_nottingham_area": rng.choice(
                [True, False], size=n_supporters, p=_p([0.68, 0.32])
            ),
            "accessibility_or_weather_sensitive": rng.choice(
                [True, False], size=n_supporters, p=_p([0.18, 0.82])
            ),
            "consent_marketing": rng.choice(
                [True, False], size=n_supporters, p=_p([0.74, 0.26])
            ),
            "consent_supporter_groups": rng.choice(
                [True, False], size=n_supporters, p=_p([0.28, 0.72])
            ),
        }
    )

    intl_mask = supporters_df["membership_tier"] == "international"
    supporters_df.loc[intl_mask, "local_nottingham_area"] = rng.choice(
        [True, False], size=intl_mask.sum(), p=_p([0.05, 0.95])
    )

    affected_blocks = ["NR-U1", "NR-U2", "NR-V1"]
    all_block_ids = blocks_df["block_id"].tolist()

    preferred_blocks = []
    companion_groups = []
    group_counter = 1

    for _, row in supporters_df.iterrows():
        arch = row["archetype"]
        if arch == "season_holder":
            blk = rng.choice(
                ["NR-U1", "NR-U2", "NR-V1", "NR-L3", "NR-L4", "WS-C2", "ES-B4", "SS-D1"],
                p=_p([0.16, 0.16, 0.14, 0.10, 0.08, 0.14, 0.11, 0.11]),
            )
        elif arch == "match_by_match_regular":
            blk = rng.choice(
                ["NR-U1", "NR-U2", "NR-V1", "NR-L3", "NR-L4", "WS-C2", "ES-B4", "SS-D1"],
                p=_p([0.18, 0.18, 0.14, 0.10, 0.08, 0.12, 0.10, 0.10]),
            )
        elif arch == "single_fixture_rival_buyer":
            blk = rng.choice(
                ["NR-U1", "NR-U2", "NR-V1", "NR-L3", "NR-L4", "WS-C2", "ES-B4", "SS-D1"],
                p=_p([0.16, 0.16, 0.14, 0.10, 0.10, 0.13, 0.13, 0.12]),
            )
        elif arch == "junior_accompanied":
            blk = rng.choice(
                ["ES-B4", "WS-C2", "SS-D1", "NR-U1", "NR-L3"],
                p=_p([0.30, 0.25, 0.20, 0.15, 0.10]),
            )
        else:
            blk = rng.choice(all_block_ids)
        preferred_blocks.append(blk)

        if arch in ("season_holder", "match_by_match_regular", "junior_accompanied") and rng.random() < 0.45:
            companion_groups.append(f"GRP-{group_counter:04d}")
            if rng.random() < 0.65:
                group_counter += 1
        else:
            companion_groups.append(None)

    supporters_df["preferred_block_id"] = preferred_blocks
    supporters_df["companion_group_id"] = companion_groups

    # 4. Ticket transactions across the 12 fixtures
    tx_rows = []
    tx_counter = 1
    arsenal_fixture = fixtures_df[fixtures_df["opponent"] == "Arsenal"].iloc[0]

    for _, sup in supporters_df.iterrows():
        arch = sup["archetype"]
        pref_blk = sup["preferred_block_id"]
        comp_grp = sup["companion_group_id"]

        if arch == "season_holder":
            attended = fixtures_df
        elif arch == "match_by_match_regular":
            n_matches = int(rng.integers(8, 13))
            chosen_idx = rng.choice(len(fixtures_df), size=n_matches, replace=False)
            attended = fixtures_df.iloc[np.sort(chosen_idx)]
        elif arch == "single_fixture_rival_buyer":
            if rng.random() < 0.85:
                attended = fixtures_df[fixtures_df["fixture_id"] == arsenal_fixture["fixture_id"]]
            else:
                single_idx = int(rng.integers(0, len(fixtures_df)))
                attended = fixtures_df.iloc[[single_idx]]
        elif arch == "international_remote":
            if rng.random() < 0.15:
                single_idx = int(rng.integers(0, len(fixtures_df)))
                attended = fixtures_df.iloc[[single_idx]]
            else:
                attended = fixtures_df.iloc[0:0]
        elif arch == "junior_accompanied":
            n_matches = int(rng.integers(2, 7))
            chosen_idx = rng.choice(len(fixtures_df), size=n_matches, replace=False)
            attended = fixtures_df.iloc[np.sort(chosen_idx)]
        else:
            n_matches = int(rng.integers(1, 5))
            chosen_idx = rng.choice(len(fixtures_df), size=n_matches, replace=False)
            attended = fixtures_df.iloc[np.sort(chosen_idx)]

        fixed_season_row = int(rng.integers(1, 28))
        for _, fx in attended.iterrows():
            blk_used = (
                pref_blk
                if (arch in ("season_holder", "match_by_match_regular") or rng.random() < 0.70)
                else rng.choice(all_block_ids)
            )
            row_num = fixed_season_row if arch == "season_holder" else int(rng.integers(1, 28))
            tier = sup["membership_tier"]
            is_nr_high_demand = blk_used in ("NR-U1", "NR-U2", "NR-V1", "NR-L3", "NR-L4")
            if tier == "season_card":
                purchase_window = "Season Card Allocation"
            elif tier == "pro":
                if is_nr_high_demand:
                    purchase_window = str(rng.choice(["Ticket Exchange / General Resale", "Pro Window"], p=[0.62, 0.38]))
                else:
                    purchase_window = str(rng.choice(["Pro Window", "Ticket Exchange / General Resale"], p=[0.84, 0.16]))
            elif tier == "plus":
                if is_nr_high_demand:
                    purchase_window = str(rng.choice(["Ticket Exchange / General Resale", "Plus Window"], p=[0.74, 0.26]))
                else:
                    purchase_window = str(rng.choice(["Plus Window", "Ticket Exchange / General Resale"], p=[0.76, 0.24]))
            elif tier == "core":
                purchase_window = str(rng.choice(["Core Window", "Ticket Exchange / General Resale"], p=[0.64, 0.36]))
            else:
                purchase_window = "Ticket Exchange / General Resale"

            tier = sup["membership_tier"]
            is_nr_high_demand = blk_used in ("NR-U1", "NR-U2", "NR-V1", "NR-L3", "NR-L4")
            if tier == "season_card":
                purchase_window = "Season Card Allocation"
            elif tier == "pro":
                if is_nr_high_demand:
                    purchase_window = str(rng.choice(["Ticket Exchange / General Resale", "Pro Window"], p=_p([0.62, 0.38])))
                else:
                    purchase_window = str(rng.choice(["Pro Window", "Ticket Exchange / General Resale"], p=_p([0.84, 0.16])))
            elif tier == "plus":
                if is_nr_high_demand:
                    purchase_window = str(rng.choice(["Ticket Exchange / General Resale", "Plus Window"], p=_p([0.74, 0.26])))
                else:
                    purchase_window = str(rng.choice(["Plus Window", "Ticket Exchange / General Resale"], p=_p([0.76, 0.24])))
            elif tier == "core":
                purchase_window = str(rng.choice(["Core Window", "Ticket Exchange / General Resale"], p=_p([0.64, 0.36])))
            else:
                purchase_window = "Ticket Exchange / General Resale"
            tier = sup["membership_tier"]
            is_nr_high_demand = blk_used in ("NR-U1", "NR-U2", "NR-V1", "NR-L3", "NR-L4")
            if tier == "season_card":
                purchase_window = "Season Card Allocation"
            elif tier == "pro":
                if is_nr_high_demand:
                    purchase_window = str(rng.choice(["Ticket Exchange / General Resale", "Pro Window"], p=_p([0.62, 0.38])))
                else:
                    purchase_window = str(rng.choice(["Pro Window", "Ticket Exchange / General Resale"], p=_p([0.84, 0.16])))
            elif tier == "plus":
                if is_nr_high_demand:
                    purchase_window = str(rng.choice(["Ticket Exchange / General Resale", "Plus Window"], p=_p([0.74, 0.26])))
                else:
                    purchase_window = str(rng.choice(["Plus Window", "Ticket Exchange / General Resale"], p=_p([0.76, 0.24])))
            elif tier == "core":
                purchase_window = str(rng.choice(["Core Window", "Ticket Exchange / General Resale"], p=_p([0.64, 0.36])))
            else:
                purchase_window = "Ticket Exchange / General Resale"
            tx_rows.append(
                {
                    "ticket_id": f"TIX-{tx_counter:06d}",
                    "supporter_id": sup["supporter_id"],
                    "fixture_id": fx["fixture_id"],
                    "opponent": fx["opponent"],
                    "block_id": blk_used,
                    "row_number": row_num,
                    "row_letter": chr(ord("A") + max(0, min(25, int(row_num) - 1))),
                    "seat_number": int(rng.integers(1, 25)),
                    "seat_label": f"{chr(ord('A') + max(0, min(25, int(row_num) - 1)))}{int(rng.integers(1, 25))}",
                    "is_front_row": row_num <= 2,
                    "companion_group_id": comp_grp,
                    "is_season_card_seat": arch == "season_holder",
                    "purchase_window": purchase_window,
                    "purchase_window": purchase_window,
                    "purchase_window": purchase_window,
                }
            )
            tx_counter += 1

    transactions_df = pd.DataFrame(tx_rows)

    blocks_df.to_csv(out_path / "stadium_blocks.csv", index=False)
    fixtures_df.to_csv(out_path / "fixtures.csv", index=False)
    supporters_df.to_csv(out_path / "supporters.csv", index=False)
    transactions_df.to_csv(out_path / "ticket_transactions.csv", index=False)

    summary_payload = {
        "n_supporters": int(len(supporters_df)),
        "n_transactions": int(len(transactions_df)),
        "membership_tier_counts": supporters_df["membership_tier"].value_counts().to_dict(),
        "archetype_counts": supporters_df["archetype"].value_counts().to_dict(),
        "blocks": blocks_df.to_dict(orient="records"),
    }
    with open(dash_path / "seed_overview.json", "w", encoding="utf-8") as f:
        json.dump(summary_payload, f, indent=2)

    return {
        "stadium_blocks": blocks_df,
        "fixtures": fixtures_df,
        "supporters": supporters_df,
        "ticket_transactions": transactions_df,
    }


if __name__ == "__main__":
    tables = generate_synthetic_data()
    for name, df in tables.items():
        print(f"{name}: {len(df)} rows")