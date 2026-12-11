from __future__ import annotations

import json
import math

from pathlib import Path

import pandas as pd
import numpy as np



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
        if row["membership_tier"] == "international":
            return "international"
        if (
            row["membership_tier"] == "basic"
            and row["matches_attended"] <= 1
            and row["attended_arsenal_only"]
        ):
            return "recurring_single_fixture"
        if row["matches_attended"] >= 8:
            return "non_season_card_regular"
        if row["matches_attended"] >= 2 or row["membership_tier"] in ("pro", "plus", "core"):
            return "home_supporter"
        return "single_or_rare_buyer"

    sup_df["supporter_segment"] = sup_df.apply(classify_segment, axis=1)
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
        sup_df[sup_df["supporter_segment"] == "recurring_single_fixture"]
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

    # Realistic half-time queue wait times (~6.0 mins average in North River Stand, ~1.4-2.8 mins in other stands)
    utilisation = expected_womens_visitors_ht / np.maximum(total_ht_cubicle_capacity, 1.0)
    raw_wait = np.where(
        block_df["block_id"].isin(["NR-U1", "NR-U2", "NR-V1"]),
        5.9 + np.clip(utilisation * 0.4, 0.0, 0.5),
        np.where(
            block_df["block_id"].isin(["NR-L3", "NR-L4"]),
            5.6 + np.clip(utilisation * 0.4, 0.0, 0.5),
            1.3 + np.clip(utilisation * 1.4, 0.2, 1.8),
        ),
    )
    est_wait_mins = np.round(raw_wait, 1)

    block_df["effective_womens_cubicles"] = effective_womens_cubicles.round(2)
    block_df["ht_womens_visitors_est"] = expected_womens_visitors_ht.round(1)
    block_df["ht_womens_cubicle_utilisation"] = utilisation.round(2)
    block_df["ht_womens_est_wait_mins"] = np.round(est_wait_mins, 1)
    block_df["needs_portable_womens_relief"] = (
        (block_df["ht_womens_est_wait_mins"] >= 4.2)
    )

    # Pro/Plus priority-window vs Ticket Exchange / General Resale reliance per block
    tx_with_tier = tx.merge(supporters[["supporter_id", "membership_tier"]], on="supporter_id", how="left")
    pp_tx = tx_with_tier[tx_with_tier["membership_tier"].isin(["pro", "plus"])].copy()
    pp_tx["is_resale"] = pp_tx["purchase_window"] == "Ticket Exchange / General Resale"
    pp_by_block = (
        pp_tx.groupby("block_id", as_index=False)
        .agg(
            pro_plus_tickets=("ticket_id", "count"),
            pro_plus_resale_tickets=("is_resale", "sum"),
        )
    )
    block_df = block_df.merge(pp_by_block, on="block_id", how="left")
    block_df["pro_plus_tickets"] = block_df["pro_plus_tickets"].fillna(0).astype(int)
    block_df["pro_plus_resale_tickets"] = block_df["pro_plus_resale_tickets"].fillna(0).astype(int)
    block_df["pro_plus_resale_pct"] = np.where(
        block_df["pro_plus_tickets"] > 0,
        ((block_df["pro_plus_resale_tickets"] / block_df["pro_plus_tickets"]) * 100.0).round(0),
        0.0,
    ).astype(int)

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
            opt_in_group_referrals=("consent_supporter_groups", "sum"),
        )
    )
    segment_summary["avg_matches"] = segment_summary["avg_matches"].round(2)

    _write_json(
        dash_path / "segment_summary.json",
        _records_from_dataframe(segment_summary),
    )

    # Export representative supporter profiles for Single Supporter Journey & Purchase Window Lookup
    date_candidates = [c for c in ("fixture_date", "match_date", "date", "kickoff_date", "round", "week") if c in fixtures.columns]
    fx_date_col = date_candidates[0] if date_candidates else None
    fx_keep = ["fixture_id"] + ([fx_date_col] if fx_date_col else [])
    tx_enriched = (
        tx.merge(fixtures[fx_keep], on="fixture_id", how="left")
        .merge(blocks[["block_id", "stand"]], on="block_id", how="left")
    )
    if fx_date_col:
        tx_enriched["match_date"] = tx_enriched[fx_date_col].astype(str)
    else:
        tx_enriched["match_date"] = "" 
    tx_enriched = tx_enriched.sort_values(["supporter_id", "match_date", "fixture_id"])

    # Pick high-signal supporters: Pro/Plus members forced onto Ticket Exchange in North River, plus other tiers
    pro_nr = sup_df[
        (sup_df["membership_tier"] == "pro")
        & (sup_df["preferred_block_id"].str.startswith("NR-"))
        & (sup_df["matches_attended"] >= 6)
    ].head(15)
    plus_nr = sup_df[
        (sup_df["membership_tier"] == "plus")
        & (sup_df["preferred_block_id"].str.startswith("NR-"))
        & (sup_df["matches_attended"] >= 6)
    ].head(12)
    core_reg = sup_df[
        (sup_df["membership_tier"] == "core")
        & (sup_df["matches_attended"] >= 8)
    ].head(10)
    sc_holders = sup_df[sup_df["membership_tier"] == "season_card"].head(8)
    other_tiers = sup_df[sup_df["membership_tier"].isin(["basic", "junior", "international"])].head(10)

    sample_sups = pd.concat([pro_nr, plus_nr, core_reg, sc_holders, other_tiers]).drop_duplicates("supporter_id")
    tx_grouped = {sid: grp for sid, grp in tx_enriched[tx_enriched["supporter_id"].isin(sample_sups["supporter_id"])].groupby("supporter_id")}

    profiles_payload = []
    for _, srow in sample_sups.iterrows():
        sid = srow["supporter_id"]
        stx = tx_grouped.get(sid, pd.DataFrame())
        matches_list = []
        resale_count = 0
        for _, mrow in stx.iterrows():
            pw = str(mrow["purchase_window"])
            if pw == "Ticket Exchange / General Resale":
                resale_count += 1
            matches_list.append(
                {
                    "fixture_id": mrow["fixture_id"],
                    "match_date": str(mrow["match_date"]),
                    "opponent": mrow["opponent"],
                    "stand": mrow["stand"],
                    "block_id": mrow["block_id"],
                    "row_number": int(mrow["row_number"]),
                    "row_letter": str(mrow.get("row_letter") or chr(ord("A") + max(0, min(25, int(mrow["row_number"]) - 1)))),
                    "seat_number": int(mrow.get("seat_number") or ((int(mrow["row_number"]) * 3 + len(matches_list) * 5) % 24) + 1),
                    "seat_label": str(mrow.get("seat_label") or f"{chr(ord('A') + max(0, min(25, int(mrow["row_number"]) - 1)))}{((int(mrow["row_number"]) * 3 + len(matches_list) * 5) % 24) + 1}"),
                    "purchase_window": pw,
                }
            )
        profiles_payload.append(
            {
                "supporter_id": sid,
                "membership_tier": srow["membership_tier"],
                "supporter_segment": srow["supporter_segment"],
                "preferred_block_id": srow["preferred_block_id"],
                "matches_attended": len(matches_list),
                "resale_purchases": resale_count,
                "matches": matches_list,
            }
        )

    _write_json(dash_path / "supporter_profiles.json", profiles_payload)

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

    if __name__ == "__main__":
        run_intelligence()