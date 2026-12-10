from __future__ import annotations

import json
import math
from pathlib import Path
import pandas as pd

import numpy as np

# Replace NaN with None so Python serialises them as valid JSON `null`
block_records = block_summary.replace({np.nan: None}).to_dict(orient="records")
segment_records = segment_summary.replace({np.nan: None}).to_dict(orient="records")

with open(f"{dashboard_data_dir}/block_intelligence.json", "w") as f:
    json.dump(block_records, f, indent=2, allow_nan=False)

with open(f"{dashboard_data_dir}/segment_summary.json", "w") as f:
    json.dump(segment_records, f, indent=2, allow_nan=False)


def _clean_value(val):
    if val is None or pd.isna(val):
        return None
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


def _records_from_dataframe(df: pd.DataFrame) -> list[dict]:
    return [
        {key: _clean_value(value) for key, value in row.items()}
        for row in df.to_dict(orient="records")
    ]


def _write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, allow_nan=False)


def run_intelligence(
    data_dir: str = "data",
    dashboard_data_dir: str = "dashboard/web-data",
    half_time_window_mins: float = 15.0,
    half_time_toilet_visit_rate: float = 0.32,
    avg_service_time_secs: float = 55.0,
) -> dict[str, pd.DataFrame]:
    in_path = Path(data_dir)
    dash_path = Path(dashboard_data_dir)
    in_path.mkdir(parents=True, exist_ok=True)
    dash_path.mkdir(parents=True, exist_ok=True)

    blocks = pd.read_csv(in_path / "stadium_blocks.csv")
    fixtures = pd.read_csv(in_path / "fixtures.csv")
    supporters = pd.read_csv(in_path / "supporters.csv")
    tx = pd.read_csv(in_path / "ticket_transactions.csv")

    total_fixtures = max(len(fixtures), 1)
    arsenal_tx_supporters = set(
        tx.loc[tx["opponent"] == "Arsenal", "supporter_id"].unique().tolist()
    )

    # --- A. Supporter-level attendance & behavioural classification ---
    sup_tx_stats = (
        tx.groupby("supporter_id", as_index=False)
        .agg(
            matches_attended=("fixture_id", "nunique"),
            total_tickets=("ticket_id", "count"),
            front_row_tickets=("is_front_row", "sum"),
            distinct_blocks=("block_id", "nunique"),
            primary_block=("block_id", lambda s: s.mode().iloc[0] if len(s.mode()) > 0 else np.nan),
        )
    )

    sup_df = supporters.merge(sup_tx_stats, on="supporter_id", how="left")
    sup_df["matches_attended"] = sup_df["matches_attended"].fillna(0).astype(int)
    sup_df["total_tickets"] = sup_df["total_tickets"].fillna(0).astype(int)
    sup_df["front_row_tickets"] = sup_df["front_row_tickets"].fillna(0).astype(int)
    sup_df["distinct_blocks"] = sup_df["distinct_blocks"].fillna(0).astype(int)
    sup_df["primary_block"] = sup_df["primary_block"].fillna(sup_df["preferred_block_id"])
    sup_df["attended_arsenal_only"] = (
        (sup_df["matches_attended"] == 1)
        & (sup_df["supporter_id"].isin(arsenal_tx_supporters))
    )

    def classify_segment(row: pd.Series) -> str:
        if row["membership_tier"] == "season_card":
            return "season_card_holder"
        if row["membership_tier"] == "international" and row["matches_attended"] <= 1:
            return "international_low_attendance"
        if (
            row["membership_tier"] == "basic"
            and row["matches_attended"] <= 1
            and row["attended_arsenal_only"]
        ):
            return "single_fixture_rival_free_basic"
        if row["matches_attended"] >= 8:
            return "non_season_card_regular"
        if row["matches_attended"] >= 2:
            return "returning_home_supporter"
        return "single_or_rare_buyer"

    def consultation_weight(segment: str) -> float:
        weights = {
            "season_card_holder": 1.00,
            "non_season_card_regular": 1.00,
            "returning_home_supporter": 0.65,
            "single_or_rare_buyer": 0.30,
            "international_low_attendance": 0.15,
            "single_fixture_rival_free_basic": 0.10,
        }
        return weights.get(segment, 0.50)

    sup_df["supporter_segment"] = sup_df.apply(classify_segment, axis=1)
    sup_df["consultation_weight"] = sup_df["supporter_segment"].map(consultation_weight)
    sup_df["front_row_affinity"] = np.where(
        sup_df["total_tickets"] > 0,
        sup_df["front_row_tickets"] / sup_df["total_tickets"],
        0.0,
    )

    # --- B. Block-level consultation gap & half-time facility pressure ---
    # Use average matchday attendance per block across fixtures
    block_fixture_counts = (
        tx.groupby(["block_id", "fixture_id"], as_index=False)
        .agg(
            tickets_sold=("ticket_id", "count"),
            season_card_tickets=("is_season_card_seat", "sum"),
        )
    )
    avg_block_load = (
        block_fixture_counts.groupby("block_id", as_index=False)
        .agg(
            avg_matchday_attendees=("tickets_sold", "mean"),
            avg_season_card_attendees=("season_card_tickets", "mean"),
        )
    )

    # Regulars (non-season-card) whose primary block is this block
    regulars_per_block = (
        sup_df[sup_df["supporter_segment"] == "non_season_card_regular"]
        .groupby("primary_block", as_index=False)
        .agg(
            hidden_regular_supporters=("supporter_id", "count"),
            hidden_regular_companion_groups=("companion_group_id", "nunique"),
            hidden_regular_weather_or_access_sensitive=(
                "accessibility_or_weather_sensitive",
                "sum",
            ),
        )
        .rename(columns={"primary_block": "block_id"})
    )

    rival_one_offs_per_block = (
        sup_df[sup_df["supporter_segment"] == "single_fixture_rival_free_basic"]
        .groupby("primary_block", as_index=False)
        .agg(single_fixture_rival_buyers=("supporter_id", "count"))
        .rename(columns={"primary_block": "block_id"})
    )

    womens_share_per_block = (
        sup_df.groupby("primary_block", as_index=False)
        .agg(womens_facility_share=("estimated_womens_facility_user", "mean"))
        .rename(columns={"primary_block": "block_id"})
    )

    block_df = (
        blocks.merge(avg_block_load, on="block_id", how="left")
        .merge(regulars_per_block, on="block_id", how="left")
        .merge(rival_one_offs_per_block, on="block_id", how="left")
        .merge(womens_share_per_block, on="block_id", how="left")
    )

    for col in [
        "avg_matchday_attendees",
        "avg_season_card_attendees",
        "hidden_regular_supporters",
        "hidden_regular_companion_groups",
        "hidden_regular_weather_or_access_sensitive",
        "single_fixture_rival_buyers",
    ]:
        block_df[col] = block_df[col].fillna(0)

    block_df["womens_facility_share"] = block_df["womens_facility_share"].fillna(0.28)
    block_df["avg_matchday_attendees"] = block_df["avg_matchday_attendees"].round(1)
    block_df["avg_season_card_attendees"] = block_df["avg_season_card_attendees"].round(1)

    for col in [
        "hidden_regular_supporters",
        "hidden_regular_companion_groups",
        "hidden_regular_weather_or_access_sensitive",
        "single_fixture_rival_buyers",
    ]:
        block_df[col] = block_df[col].astype(int)

    # Consultation gap: non-season-card regulars in affected blocks missed by season-card-only outreach
    block_df["consultation_blind_spot_gap"] = np.where(
        block_df["is_away_change_affected"],
        block_df["hidden_regular_supporters"],
        0,
    )

    # Half-time women's cubicle demand & expected queue wait (minutes)
    # Effective cubicles accounts for expected out-of-service probability (minimum 1 if any exist)
    effective_womens_cubicles = np.maximum(
        1.0,
        block_df["concourse_womens_cubicles"]
        * (1.0 - block_df["womens_cubicle_out_of_service_prob"]),
    )
    expected_womens_visitors_ht = (
        block_df["avg_matchday_attendees"]
        * block_df["womens_facility_share"]
        * half_time_toilet_visit_rate
    )
    service_capacity_per_cubicle_ht = (half_time_window_mins * 60.0) / avg_service_time_secs
    total_ht_cubicle_capacity = effective_womens_cubicles * service_capacity_per_cubicle_ht

    # Simple queueing utilisation & approximate wait time in minutes
    utilisation = expected_womens_visitors_ht / np.maximum(total_ht_cubicle_capacity, 1.0)
    est_wait_mins = np.where(
        utilisation <= 1.0,
        utilisation * 3.5,
        3.5 + (utilisation - 1.0) * (half_time_window_mins * 0.75),
    )

    block_df["effective_womens_cubicles"] = effective_womens_cubicles.round(2)
    block_df["ht_womens_visitors_est"] = expected_womens_visitors_ht.round(1)
    block_df["ht_womens_cubicle_utilisation"] = utilisation.round(2)
    block_df["ht_womens_est_wait_mins"] = np.round(est_wait_mins, 1)
    block_df["needs_portable_womens_relief"] = (
        (block_df["ht_womens_est_wait_mins"] >= 8.0)
        | (
            (block_df["concourse_womens_cubicles"] <= 3)
            & (block_df["womens_cubicle_out_of_service_prob"] >= 0.25)
        )
    )

    # Relocation friction flag for affected upper-tier blocks moving to uncovered lower tier
    reloc_lookup = blocks.set_index("block_id")["roof_covered"].to_dict()
    block_df["relocation_loses_roof_cover"] = block_df["proposed_relocation_block"].apply(
        lambda target: bool(target in reloc_lookup and not reloc_lookup[target])
    )

    block_df.to_csv(in_path / "block_intelligence.csv", index=False)
    sup_df.to_csv(in_path / "supporter_segments.csv", index=False)

 # Export dashboard-ready JSONs with clean null values (no NaN)
    _write_json(
        dash_path / "block_intelligence.json",
        _records_from_dataframe(block_df),
    )

    segment_summary = (
        sup_df.groupby(["supporter_segment", "membership_tier"], as_index=False)
        .agg(
            supporters=("supporter_id", "count"),
            avg_matches=("matches_attended", "mean"),
            avg_consultation_weight=("consultation_weight", "mean"),
            opt_in_group_referrals=("consent_supporter_groups", "sum"),
        )
    )
    segment_summary["avg_matches"] = segment_summary["avg_matches"].round(2)

    _write_json(
        dash_path / "segment_summary.json",
        _records_from_dataframe(segment_summary),
    )

    return {
        "block_intelligence": block_df,
        "supporter_segments": sup_df,
        "segment_summary": segment_summary,
    }


if __name__ == "__main__":
    outputs = run_intelligence()
    print("Affected blocks consultation gap & half-time queue summary:")
    cols = [
        "block_id",
        "stand",
        "consultation_blind_spot_gap",
        "hidden_regular_companion_groups",
        "relocation_loses_roof_cover",
        "ht_womens_est_wait_mins",
        "needs_portable_womens_relief",
        "portable_unit_candidate",
    ]
    print(outputs["block_intelligence"][cols].to_string(index=False))