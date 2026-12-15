const SEGMENT_LABELS = {
  home_supporter: "Home Supporter",
  international: "International",
  non_season_card_regular: "Non-Season-Card Regular",
  recurring_single_fixture: "Recurring Single-Fixture Buyer",
  season_card_holder: "Season Card Holder",
  single_or_rare_buyer: "Single or Rare Buyer",
};

const TIER_LABELS = {
  season_card: "Season Card",
  pro: "Pro",
  plus: "Plus",
  core: "Core",
  basic: "Basic",
  junior: "Junior",
  international: "International",
};

function formatSegmentLabel(code) {
  if (!code) return "Unknown";
  if (code === "All") return "All";
  return SEGMENT_LABELS[code] || code.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatTierLabel(code) {
  if (!code) return "-";
  return TIER_LABELS[code] || code.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

let blocksData = [];
let segmentsData = [];
let briefData = {};

async function loadDashboard() {
  try {
    const basePath = window.location.pathname.includes("/dashboard")
      ? "/dashboard/web-data"
      : "web-data";

    const [blocksRes, segmentsRes, briefRes, profilesRes] = await Promise.all([
      fetch(`${basePath}/block_intelligence.json`),
      fetch(`${basePath}/segment_summary.json`),
      fetch(`${basePath}/crm_activation_brief.json`),
      fetch(`${basePath}/supporter_profiles.json`),
    ]);

    if (!blocksRes.ok || !segmentsRes.ok || !briefRes.ok || !profilesRes.ok) {
      throw new Error(
        `JSON fetch failed (blocks=${blocksRes.status}, segments=${segmentsRes.status}, brief=${briefRes.status}, profiles=${profilesRes.status})`
      );
    }

    blocksData = await blocksRes.json();
    segmentsData = await segmentsRes.json();
    briefData = await briefRes.json();
    const profilesData = await profilesRes.json();

    renderKPIs(blocksData, briefData);
    renderBlocksTable(blocksData);
    renderSegmentsTable(segmentsData);
    renderBrief(briefData);
    renderSupporterLookup(profilesData);
    renderStandChart(blocksData);
    renderSegmentChart(segmentsData);
  } catch (err) {
    console.error("Dashboard load error:", err);
    const panel =
      document.getElementById("brief-panel") ||
      document.getElementById("decision-brief") ||
      document.querySelector(".brief-panel");

    if (panel) {
      panel.innerHTML = `
        <p class="muted">Unable to load JSON files (${err.message}). Run <code>python src/generate_data.py</code>,
        <code>python src/intelligence.py</code>, and <code>python src/handoff.py</code> first.</p>
      `;
    }
  }
}

function renderKPIs(blocks, brief) {
  const standFilter = document.getElementById("stand-filter")?.value || "ALL";
  const affectedEl =
    document.getElementById("affected-only-toggle") ||
    document.getElementById("affected-only");
  const affectedOnly = affectedEl ? affectedEl.checked : false;

  const isFiltered = standFilter !== "ALL" || affectedOnly;

  const scopedBlocks = blocks.filter((b) => {
    const matchesStand = standFilter === "ALL" || b.stand === standFilter;
    const matchesAffected =
      !affectedOnly || (b.is_away_change_affected ?? b.affected_by_away_change);
    return matchesStand && matchesAffected;
  });

  const affectedScoped = scopedBlocks.filter(
    (b) => b.is_away_change_affected ?? b.affected_by_away_change
  );

  const missedRegulars = isFiltered
    ? affectedScoped.reduce((sum, b) => sum + (b.hidden_regular_supporters ?? 0), 0)
    : (brief.consultation_handoff?.estimated_missed_supporters_if_season_card_only ??
        affectedScoped.reduce((sum, b) => sum + (b.hidden_regular_supporters ?? 0), 0));

  const companionGroups = isFiltered
    ? affectedScoped.reduce(
        (sum, b) => sum + (b.hidden_regular_companion_groups ?? 0),
        0
      )
    : (brief.consultation_handoff?.recurring_companion_groups_to_preserve ??
        affectedScoped.reduce(
          (sum, b) => sum + (b.hidden_regular_companion_groups ?? 0),
          0
        ));

  const peakWait = scopedBlocks.length
    ? Math.max(...scopedBlocks.map((b) => b.ht_womens_est_wait_mins ?? 0))
    : 0;

  const rivalCount = isFiltered
    ? scopedBlocks.reduce(
        (sum, b) => sum + (b.single_fixture_rival_buyers ?? 0),
        0
      )
    : (brief.audience_hygiene_handoff?.count ??
        brief.crm_inputs?.audience_hygiene_and_bot_flagging?.count ??
        scopedBlocks.reduce(
          (sum, b) => sum + (b.single_fixture_rival_buyers ?? 0),
          0
        ));

  const totalSegOptIns = Array.isArray(segmentsData)
    ? segmentsData.reduce(
        (sum, s) => sum + (Number(s.opt_in_group_referrals) || 0),
        0
      )
    : 0;
  const totalSupporters = Array.isArray(segmentsData)
    ? segmentsData.reduce((sum, s) => sum + (Number(s.supporters) || 0), 0)
    : 0;
  const scopedCap = scopedBlocks.reduce(
    (sum, b) => sum + (Number(b.capacity) || 0),
    0
  );
  const allCap = blocks.reduce((sum, b) => sum + (Number(b.capacity) || 0), 0);

  const baseOptIns =
    brief.supporter_group_referrals?.opted_in_records_exported ??
    brief.supporter_group_referrals?.opted_in_supporters_count ??
    brief.supporter_group_handoff?.opted_in_supporters_count ??
    brief.crm_inputs?.supporter_group_referral_list?.opted_in_supporters_count ??
    totalSegOptIns;

  const groupOptIns = isFiltered
    ? (allCap > 0 ? Math.round(baseOptIns * (scopedCap / allCap)) : 0)
    : baseOptIns;

  const setKPI = (ids, val) => {
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = val;
        return;
      }
    }
  };
  setKPI(["kpi-overlooked-regulars", "kpi-missed-regulars"], missedRegulars.toLocaleString());
  setKPI(["kpi-companion-groups"], companionGroups.toLocaleString());
  const compCard = document.getElementById("kpi-companion-groups")?.closest(".kpi-card");
  const compDetail = compCard?.querySelector(".kpi-detail");
  if (compDetail) {
    if (standFilter === "ALL" || standFilter === "North River Stand") {
      compDetail.textContent = "Linked matchday clusters in NR-U1/U2/V1";
    } else {
      compDetail.textContent = `Linked matchday clusters in ${standFilter}`;
    }
  }
  setKPI(["kpi-peak-wait", "kpi-womens-wait"], `${peakWait.toFixed(1)} mins`);
  setKPI(["kpi-rival-buyers"], rivalCount.toLocaleString());
  setKPI(["kpi-consented-referrals", "kpi-group-optins"], groupOptIns.toLocaleString());
}
function renderBlocksTable(blocks) {
  const standFilter = document.getElementById("stand-filter").value;
  const affectedEl = document.getElementById("affected-only-toggle") || document.getElementById("affected-only");
  const affectedOnly = affectedEl ? affectedEl.checked : false;

  const filtered = blocks.filter((b) => {
    const matchesStand = standFilter === "ALL" || b.stand === standFilter;
    const matchesAffected = !affectedOnly || (b.is_away_change_affected ?? b.affected_by_away_change);
    return matchesStand && matchesAffected;
  });

  const tbody = document.querySelector("#blocks-table tbody");
  tbody.innerHTML = filtered
    .map((b) => {
      const wait = b.ht_womens_est_wait_mins ?? 0;
      const pressureLevel =
        wait >= 8 ? "High" : wait >= 4 ? "Moderate" : "Low";
      const pressureClass =
        pressureLevel === "High"
          ? "badge-high"
          : pressureLevel === "Moderate"
          ? "badge-mod"
          : "badge-low";

      const shelterNote = `${b.roof_covered ? "Roofed" : "Exposed"} / ${
        b.safe_standing ? "Safe Standing" : "Seated"
      }`;
      const tradeoffNote = b.proposed_relocation_block
        ? `Move to ${b.proposed_relocation_block}${
            b.relocation_loses_roof_cover ? " (loses roof)" : ""
          }`
        : b.goal_netting_sightline_issue
        ? "Goal netting sightline risk"
        : "Standard sightline";
      const mitigation = b.needs_portable_womens_relief
        ? `Add portable units (${b.portable_unit_candidate || b.nearby_gate})`
        : "Existing concourse adequate";

      return `
        <tr class="${(b.is_away_change_affected ?? b.affected_by_away_change) ? "row-highlight" : ""}">
          <td><strong>${b.block_id}</strong></td>
          <td>${b.stand} (${b.tier_level})</td>
          <td>${(b.avg_season_card_attendees ?? 0).toFixed(1)}</td>
          <td><strong>${b.hidden_regular_supporters ?? 0}</strong></td>
          <td>${b.hidden_regular_companion_groups ?? 0}</td>
          <td>${shelterNote}</td>
          <td>${tradeoffNote}</td>
          <td>${b.concourse_womens_cubicles ?? 0} / ${(b.effective_womens_cubicles ?? 0).toFixed(2)}</td>
          <td><span class="badge ${pressureClass}">${wait.toFixed(1)}m (${pressureLevel})</span></td>
          <td>${mitigation}</td>
        </tr>
      `;
    })
    .join("");
}

function renderSegmentsTable(segments) {
  const tbody = document.querySelector("#segments-table tbody");
  tbody.innerHTML = segments
    .map(
      (s) => `
      <tr>
        <td><strong>${formatSegmentLabel(s.supporter_segment)}</strong></td>
        <td>${formatTierLabel(s.membership_tier)}</td>
        <td>${s.supporters}</td>
        <td>${(s.avg_matches ?? 0).toFixed(1)}</td>
        <td>${s.opt_in_group_referrals ?? 0}</td>
      </tr>
    `
    )
    .join("");
}

function renderBrief(brief) {
  const container =
    document.getElementById("brief-container") ||
    document.getElementById("brief-panel");
  if (!container || !brief) return;

  const c =
    brief.consultation_handoff ||
    brief.crm_inputs?.consultation_outreach ||
    {};
  const h =
    brief.audience_hygiene_handoff ||
    brief.crm_inputs?.audience_hygiene_and_bot_flagging ||
    {};
  const g =
    brief.supporter_group_referrals ||
    brief.supporter_group_handoff ||
    brief.crm_inputs?.supporter_group_referral_list ||
    {};

  const cohort = c.target_cohort || "N/A";
  const action = c.recommended_crm_input_action || "N/A";
  const guardrail = c.measurement_guardrail || "Pending definition";
  const missedCount = c.estimated_missed_supporters_if_season_card_only;
  const companionCount = c.recurring_companion_groups_to_preserve;

  const rivalCount = h.count ?? 0;
  const rivalCohort = h.cohort || "Single-fixture rival pattern";
  const rivalAction = h.recommended_crm_input_action || "N/A";

  const consentGate = g.consent_gate || "Explicit unbundled UK GDPR opt-in required prior to handoff (never used for protected-characteristic targeting)";
  const rawOptedIn =
    g.opted_in_records_exported ??
    g.opted_in_supporters_count ??
    (Array.isArray(segmentsData)
      ? segmentsData.reduce((sum, s) => sum + (Number(s.opt_in_group_referrals) || 0), 0)
      : 0);
  const optedInCount = Number(rawOptedIn || 0).toLocaleString();
  const exportFile = g.export_file || "briefs/supporter_group_referrals_opted_in.csv";

  container.innerHTML = `
    <div class="brief-item">
      <h3>Consultation Outreach Input</h3>
      <p><strong>Cohort:</strong> ${cohort}</p>
      ${
        missedCount != null || companionCount != null
          ? `<p><strong>Scope:</strong> ${missedCount ?? 0} non-SC regulars missed by SC-only outreach; ${companionCount ?? 0} companion groups to preserve</p>`
          : ""
      }
      <p><strong>Action:</strong> ${action}</p>
      <p><strong>Measurement:</strong> ${guardrail}</p>
    </div>
    <div class="brief-item">
      <h3>Audience Hygiene (One-Fixture Rival Pattern)</h3>
      <p><strong>Identified:</strong> ${rivalCount} accounts (${rivalCohort})</p>
      <p><strong>Action:</strong> ${rivalAction}</p>
    </div>
    <div class="brief-item">
      <h3>GDPR-Gated Supporter Group Handoff</h3>
      <p><strong>Consent Gate:</strong> ${consentGate}</p>
      <p><strong>Verified Opt-Ins:</strong> ${optedInCount} supporters (${exportFile})</p>
    </div>
    <div class="brief-item">
      <h3>Cross-Sport Affinity &amp; Youth Pathway (Women's Football &amp; Netball)</h3>
      <p><strong>Cohort &amp; Signal:</strong> Junior accounts and family/companion clusters showing cross-sport attendance or interest in women's football and netball alongside home match engagement.</p>
      <p><strong>Action:</strong> Surface cross-sport discovery opportunities introducing young girls and family households to affiliated women's teams without relying on demographic inference alone.</p>
      <p><strong>Governance:</strong> Route under-18 / Junior engagement through linked parent or guardian consent and explicit marketing preferences under UK GDPR.</p>
    </div>
  `;
}



function renderSupporterLookup(profiles) {
  const selectEl = document.getElementById("supporter-select");
  const badgesEl = document.getElementById("supporter-summary-badges");
  const tbodyEl = document.querySelector("#supporter-matches-table tbody");
  if (!selectEl || !tbodyEl) return;

  const list = Array.isArray(profiles) ? profiles : [];
  if (!list.length) {
    selectEl.innerHTML = `<option value="">No supporter profiles found</option>`;
    return;
  }

  selectEl.innerHTML = list
    .map(
      (p) =>
        `<option value="${p.supporter_id}">${p.supporter_id} (${formatTierLabel(p.membership_tier)} · ${formatSegmentLabel(p.supporter_segment)})</option>`
    )
    .join("");

  const updateView = (supporterId) => {
    const profile = list.find((p) => p.supporter_id === supporterId) || list[0];
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="badge">Tier: ${formatTierLabel(profile.membership_tier)}</span>
        <span class="badge">Segment: ${formatSegmentLabel(profile.supporter_segment)}</span>
        <span class="badge">Preferred Block: ${profile.preferred_block_id || "-"}</span>
        <span class="badge">Matches: ${profile.matches_attended ?? 0}</span>
        <span class="badge">Resale Purchases: ${profile.resale_purchases ?? 0}</span>
      `;
    }

    const matches = Array.isArray(profile.matches) ? profile.matches : [];
    tbodyEl.innerHTML = matches
      .map((m) => {
        const standBlock = [m.stand, m.block_id].filter(Boolean).join(" · ") || "-";
        return `
          <tr>
            <td><strong>${m.fixture_id || "-"}</strong></td>
            <td>${m.opponent || "-"}</td>
            <td>${standBlock}</td>
            <td><strong>${m.seat_label || "-"}</strong></td>
            <td>${m.purchase_window || "-"}</td>
          </tr>
        `;
      })
      .join("");
  };

  selectEl.onchange = () => updateView(selectEl.value);
  updateView(selectEl.value);
}

let standChartMetric = "seats";
let standChartSelected = "All Stands";

function renderStandChart(blocks) {
  const container = document.getElementById("stand-bar-chart");
  if (!container) return;

  const allBlocks = Array.isArray(blocks) ? blocks : [];
  const standNames = Array.from(
    new Set(allBlocks.map((b) => b.stand).filter(Boolean))
  );

  const standStats = standNames.map((stand) => {
    const sb = allBlocks.filter((b) => b.stand === stand);
    const capacity = sb.reduce(
      (sum, b) => sum + (Number(b.capacity ?? b.seats ?? 0) || 0),
      0
    );
    const waits = sb.map((b) => Number(b.ht_womens_est_wait_mins ?? 0) || 0);
    const avgWait = waits.length
      ? waits.reduce((a, b) => a + b, 0) / waits.length
      : 0;
    const missedRegulars = sb.reduce(
      (sum, b) => sum + (Number(b.non_sc_regulars_8plus ?? b.hidden_regular_supporters ?? 0) || 0),
      0
    );
    const affectedCount = sb.filter(
      (b) => (b.is_away_change_affected ?? b.affected_by_away_change) ?? b.away_change_affected
    ).length;
    return { stand, capacity, avgWait, missedRegulars, affectedCount, blocks: sb };
  });

  const activeStats =
    standChartSelected === "All Stands"
      ? standStats
      : standStats.filter((st) => st.stand === standChartSelected);

  const summaryCapacity = activeStats.reduce((sum, st) => sum + st.capacity, 0);
  const summaryAvgWait = activeStats.length
    ? activeStats.reduce((sum, st) => sum + st.avgWait, 0) / activeStats.length
    : 0;
  const summaryMissed = activeStats.reduce((sum, st) => sum + st.missedRegulars, 0);

  const readout = document.getElementById("stand-chart-readout");
  if (readout) {
    if (standChartMetric === "seats") {
      readout.textContent = `Seat Capacity · ${summaryCapacity.toLocaleString()} total seats`;
    } else if (standChartMetric === "wait") {
      readout.textContent = `Avg HT Women's Wait · ${summaryAvgWait.toFixed(1)} min avg`;
    } else {
      readout.textContent = `Missed Regulars (8+) · ${summaryMissed.toLocaleString()} supporters`;
    }
  }

  const noteText =
    standChartSelected === "North River Stand"
      ? "North River Stand: elevated half-time women's queue waits and upper-block away-allocation changes."
      : standChartSelected === "All Stands"
      ? "All Stands: click a metric card or filter pill below to compare stands."
      : `${standChartSelected}: ${activeStats[0]?.blocks?.length ?? 0} blocks · ${
          activeStats[0]?.affectedCount ?? 0
        } away-change affected · ${summaryMissed.toLocaleString()} missed regulars (8+).`;

  const isAlertAccent =
    standChartMetric === "wait" ||
    standChartMetric === "missed" ||
    standChartSelected === "North River Stand";
  const accentPrimary = isAlertAccent ? "#b91c1c" : "#b91c1c";
  const accentTint = isAlertAccent ? "#fef2f2" : "#fef2f2";

  const pills = ["All Stands", ...standNames].map((label) => {
    const shortLabel = label.replace(/ Stand$/i, "");
    const active = standChartSelected === label;
    return `<button type="button" class="stand-pill-btn" data-stand="${label}" style="padding:7px 14px;border-radius:999px;border:1.5px solid ${
      active ? accentPrimary : "#e5e7eb"
    };background:${active ? accentTint : "#f3f4f6"};color:${
      active ? "#111827" : "#374151"
    };font-weight:${active ? "600" : "500"};cursor:pointer;font-size:0.85rem;">${shortLabel}</button>`;
  });

  const metricVal = (st) =>
    standChartMetric === "seats"
      ? st.capacity
      : standChartMetric === "wait"
      ? st.avgWait
      : st.missedRegulars;

  const maxMetric = Math.max(0.1, ...standStats.map((st) => metricVal(st)));

  const bars = standStats
    .map((st) => {
      const val = metricVal(st);
      const pct = Math.max(6, Math.min(100, Math.round((val / maxMetric) * 100)));
      const dimmed =
        standChartSelected !== "All Stands" && standChartSelected !== st.stand;
      const formattedVal =
        standChartMetric === "seats"
          ? st.capacity.toLocaleString()
          : standChartMetric === "wait"
          ? `${st.avgWait.toFixed(1)}m`
          : st.missedRegulars.toLocaleString();
      const barColor =
        standChartMetric === "wait"
          ? st.avgWait >= 4.0
            ? "#b91c1c"
            : "#b91c1c"
          : standChartMetric === "missed"
          ? st.missedRegulars > 0
            ? "#b91c1c"
            : "#b91c1c"
          : st.stand === "North River Stand"
          ? "#b91c1c"
          : "#b91c1c";

      return `
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;flex:1;min-width:72px;opacity:${
          dimmed ? "0.4" : "1"
        };transition:opacity 0.15s ease;">
          <span style="font-size:0.75rem;font-variant-numeric:tabular-nums;color:#4b5563;">${formattedVal}</span>
          <div style="width:100%;height:185px;display:flex;align-items:flex-end;justify-content:center;border-bottom:1px solid #e5e7eb;padding-bottom:2px;">
            <div style="width:42px;height:${pct}%;background:${barColor};border-radius:10px 10px 0 0;transition:height 0.2s ease,background-color 0.2s ease;"></div>
          </div>
          <span style="font-size:0.8rem;color:#1f2937;text-align:center;">${st.stand}</span>
        </div>
      `;
    })
    .join("");

  const cardStyle = (key, activeBorder, activeBg) =>
    `text-align:left;padding:10px 12px;border-radius:10px;border:1.5px solid ${
      standChartMetric === key ? activeBorder : "transparent"
    };background:${standChartMetric === key ? activeBg : "rgba(255,255,255,0.6)"};cursor:pointer;transition:all 0.15s ease;`;

  container.innerHTML = `
    <div style="background:#f5f6f8;border-radius:14px;padding:16px 18px;margin-bottom:16px;">
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding-bottom:12px;border-bottom:1px solid #e5e7eb;">
        <button type="button" data-metric="wait" style="${cardStyle("wait", "#b91c1c", "#fef2f2")}">
          <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">AVG HT WAIT (MINS)</div>
          <div style="font-size:1.25rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${summaryAvgWait.toFixed(1)} min</div>
        </button>
        <button type="button" data-metric="seats" style="${cardStyle("seats", "#b91c1c", "#fef2f2")}">
          <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">TOTAL CAPACITY</div>
          <div style="font-size:1.25rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${summaryCapacity.toLocaleString()}</div>
        </button>
        <button type="button" data-metric="missed" style="${cardStyle("missed", "#b91c1c", "#fef2f2")}">
          <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">MISSED REGULARS (8+)</div>
          <div style="font-size:1.25rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${summaryMissed.toLocaleString()}</div>
        </button>
      </div>
      <p style="margin:10px 0 0;font-size:0.875rem;color:#4b5563;line-height:1.45;min-height:2.9em;display:flex;align-items:center;">${noteText}</p>
    </div>

    <div style="font-size:0.7rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:8px;">SELECT METRIC</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);background:#f3f4f6;border-radius:999px;padding:3px;margin-bottom:16px;">
      <button type="button" data-metric="wait" style="padding:8px 10px;border-radius:999px;border:${
        standChartMetric === "wait" ? "1.5px solid #b91c1c" : "1.5px solid transparent"
      };background:${standChartMetric === "wait" ? "#ffffff" : "transparent"};color:#111827;font-weight:${
    standChartMetric === "wait" ? "600" : "500"
  };cursor:pointer;font-size:0.84rem;">Avg HT Wait (mins)</button>
      <button type="button" data-metric="seats" style="padding:8px 10px;border-radius:999px;border:${
        standChartMetric === "seats" ? "1.5px solid #15803d" : "1.5px solid transparent"
      };background:${standChartMetric === "seats" ? "#ffffff" : "transparent"};color:#111827;font-weight:${
    standChartMetric === "seats" ? "600" : "500"
  };cursor:pointer;font-size:0.84rem;">Seat Capacity</button>
      <button type="button" data-metric="missed" style="padding:8px 10px;border-radius:999px;border:${
        standChartMetric === "missed" ? "1.5px solid #b91c1c" : "1.5px solid transparent"
      };background:${standChartMetric === "missed" ? "#ffffff" : "transparent"};color:#111827;font-weight:${
    standChartMetric === "missed" ? "600" : "500"
  };cursor:pointer;font-size:0.84rem;">Missed Regulars (8+)</button>
    </div>

    <div style="font-size:0.7rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:8px;">FILTER STAND</div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px;">
      ${pills.join("")}
    </div>

    <div style="display:flex;align-items:flex-end;gap:14px;padding-top:8px;">
      ${bars}
    </div>
  `;

  container.querySelectorAll("[data-metric]").forEach((btn) => {
    btn.addEventListener("click", () => {
      standChartMetric = btn.getAttribute("data-metric");
      renderStandChart(allBlocks);
    });
  });

  container.querySelectorAll("[data-stand]").forEach((btn) => {
    btn.addEventListener("click", () => {
      standChartSelected = btn.getAttribute("data-stand");
      renderStandChart(allBlocks);
    });
  });
}

let segChartMode = "supporters";
let segChartFilter = "All";

function renderSegmentChart(segments) {
  const container = document.getElementById("segment-bar-chart");
  if (!container) return;

  const list = Array.isArray(segments) ? segments : [];
  const filtered =
    segChartFilter === "All"
      ? list
      : list.filter((item) => (item.supporter_segment || item.segment || "") === segChartFilter);

  const grouped = new Map();
  for (const item of filtered) {
    const label = item.supporter_segment || item.segment || "Unknown";
    const cur = grouped.get(label) || { label, supporters: 0, referrals: 0, matchSum: 0, rows: 0 };
    const sup = Number(item.supporters ?? item.count ?? 0) || 0;
    const ref = Number(item.opt_in_group_referrals ?? 0) || 0;
    const avgM = Number(item.avg_matches ?? 0) || 0;
    cur.supporters += sup;
    cur.referrals += ref;
    cur.matchSum += avgM * Math.max(1, sup);
    cur.rows += 1;
    grouped.set(label, cur);
  }

  const rows = Array.from(grouped.values()).map((r) => ({
    ...r,
    avgMatches: r.supporters > 0 ? r.matchSum / r.supporters : 0,
  }));

  const metricVal = (r) =>
    segChartMode === "referrals" ? r.referrals : segChartMode === "matches" ? r.avgMatches : r.supporters;

  rows.sort((a, b) => metricVal(b) - metricVal(a));

  const totalSupporters = rows.reduce((acc, r) => acc + r.supporters, 0);
  const totalReferrals = rows.reduce((acc, r) => acc + r.referrals, 0);
  const weightedMatches =
    totalSupporters > 0
      ? rows.reduce((acc, r) => acc + r.avgMatches * r.supporters, 0) / totalSupporters
      : 0;

  const readout = document.getElementById("segment-chart-readout");
  if (readout) {
    readout.textContent = `${totalSupporters.toLocaleString()} supporters · ${totalReferrals.toLocaleString()} opt-in referrals`;
  }

  const allSegmentNames = Array.from(
    new Set(list.map((item) => item.supporter_segment || item.segment).filter(Boolean))
  );

  const pills = ["All", ...allSegmentNames].map((name) => {
    const active = segChartFilter === name;
    const isAlert = name.includes("single") || name.includes("rival");
    const borderCol = active ? (isAlert ? "#b91c1c" : "#b91c1c") : "#e5e7eb";
    const bgCol = active ? (isAlert ? "#fef2f2" : "#fef2f2") : "#f3f4f6";
    return `<button type="button" data-seg-filter="${name}" style="padding:6px 12px;border-radius:999px;border:1.5px solid ${borderCol};background:${bgCol};color:#111827;font-weight:${
      active ? "600" : "500"
    };cursor:pointer;font-size:0.8rem;">${formatSegmentLabel(name)}</button>`;
  });

  const maxVal = Math.max(0.1, ...rows.map((r) => metricVal(r)));
  const bars = rows
    .map((r) => {
      const val = metricVal(r);
      const pct = Math.max(4, Math.min(100, Math.round((val / maxVal) * 100)));
      const isAlert = r.label.includes("single") || r.label.includes("rival");
      const barColor = "#b91c1c";
      const labelText =
        segChartMode === "matches"
          ? `${val.toFixed(1)} matches`
          : val.toLocaleString();
      return `
        <div style="display:grid;grid-template-columns:165px 1fr 108px;gap:10px;align-items:center;margin:8px 0;">
          <span style="font-size:0.82rem;color:#1f2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${formatSegmentLabel(r.label)}</span>
          <div style="background:#f3f4f6;border-radius:999px;height:14px;overflow:hidden;">
            <div style="width:${pct}%;height:100%;background:${barColor};border-radius:999px;transition:width 0.2s ease;"></div>
          </div>
          <span style="font-size:0.8rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#374151;text-align:right;white-space:nowrap;">${labelText}</span>
        </div>
      `;
    })
    .join("");

  const segCardStyle = (modeKey) =>
    `text-align:left;padding:10px 12px;border-radius:10px;border:1.5px solid ${
      segChartMode === modeKey ? "#b91c1c" : "transparent"
    };background:${segChartMode === modeKey ? "#fef2f2" : "rgba(255,255,255,0.6)"};cursor:pointer;transition:all 0.15s ease;`;

  container.innerHTML = `
    <div style="background:#f5f6f8;border-radius:14px;padding:14px 16px;margin-bottom:14px;">
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding-bottom:10px;border-bottom:1px solid #e5e7eb;">
        <button type="button" data-seg-mode="supporters" style="${segCardStyle("supporters")}">
          <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">SUPPORTERS</div>
          <div style="font-size:1.2rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${totalSupporters.toLocaleString()}</div>
        </button>
        <button type="button" data-seg-mode="referrals" style="${segCardStyle("referrals")}">
          <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">FAN GROUP OPT-INS</div>
          <div style="font-size:1.2rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#15803d;margin-top:2px;">${totalReferrals.toLocaleString()}</div>
        </button>
        <button type="button" data-seg-mode="matches" style="${segCardStyle("matches")}">
          <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">AVG MATCHES</div>
          <div style="font-size:1.2rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${weightedMatches.toFixed(1)}</div>
        </button>
      </div>
      <p style="margin:8px 0 0;font-size:0.82rem;color:#4b5563;min-height:2.4em;display:flex;align-items:center;">Click any summary tile or filter pill above to compare supporter volume, fan-group opt-ins, and average attendance by segment.</p>
    </div>

    <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:6px;">SELECT METRIC</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);background:#f3f4f6;border-radius:999px;padding:3px;margin-bottom:12px;">
      <button type="button" data-seg-mode="supporters" style="padding:7px 10px;border-radius:999px;border:${
        segChartMode === "supporters" ? "1.5px solid #15803d" : "1.5px solid transparent"
      };background:${segChartMode === "supporters" ? "#ffffff" : "transparent"};color:#111827;font-weight:${
    segChartMode === "supporters" ? "600" : "500"
  };cursor:pointer;font-size:0.82rem;">Supporters</button>
      <button type="button" data-seg-mode="referrals" style="padding:7px 10px;border-radius:999px;border:${
        segChartMode === "referrals" ? "1.5px solid #15803d" : "1.5px solid transparent"
      };background:${segChartMode === "referrals" ? "#ffffff" : "transparent"};color:#111827;font-weight:${
    segChartMode === "referrals" ? "600" : "500"
  };cursor:pointer;font-size:0.82rem;">Fan Group Opt-Ins</button>
      <button type="button" data-seg-mode="matches" style="padding:7px 10px;border-radius:999px;border:${
        segChartMode === "matches" ? "1.5px solid #15803d" : "1.5px solid transparent"
      };background:${segChartMode === "matches" ? "#ffffff" : "transparent"};color:#111827;font-weight:${
    segChartMode === "matches" ? "600" : "500"
  };cursor:pointer;font-size:0.82rem;">Avg Matches</button>
    </div>

    <div style="font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:6px;">FILTER SEGMENT</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
      ${pills.join("")}
    </div>

    <div style="min-height:220px;">${bars || "<p class='muted'>No segments match filter.</p>"}</div>
  `;

  container.querySelectorAll("[data-seg-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      segChartMode = btn.getAttribute("data-seg-mode");
      renderSegmentChart(list);
    });
  });

  container.querySelectorAll("[data-seg-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      segChartFilter = btn.getAttribute("data-seg-filter");
      renderSegmentChart(list);
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document
    .getElementById("stand-filter")
    ?.addEventListener("change", () => { renderKPIs(blocksData, briefData); renderBlocksTable(blocksData); renderStandChart(blocksData); });
  document
    .getElementById("affected-only")
    ?.addEventListener("change", () => { renderKPIs(blocksData, briefData); renderBlocksTable(blocksData); renderStandChart(blocksData); });

  loadDashboard();
});