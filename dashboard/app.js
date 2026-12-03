let blocksData = [];
let segmentsData = [];
let briefData = {};

async function loadDashboard() {
  try {
    const basePath = window.location.pathname.includes("/dashboard")
      ? "/dashboard/web-data"
      : "web-data";

    const [blocksRes, segmentsRes, briefRes] = await Promise.all([
      fetch(`${basePath}/block_intelligence.json`),
      fetch(`${basePath}/segment_summary.json`),
      fetch(`${basePath}/crm_activation_brief.json`),
    ]);

    if (!blocksRes.ok || !segmentsRes.ok || !briefRes.ok) {
      throw new Error("Dashboard JSON files not found.");
    }

    blocksData = await blocksRes.json();
    segmentsData = await segmentsRes.json();
    briefData = await briefRes.json();

    renderKPIs(blocksData, briefData);
    renderBlocksTable(blocksData);
    renderSegmentsTable(segmentsData);
    renderBrief(briefData);
  } catch (err) {
    document.getElementById("brief-panel").innerHTML = `
      <p class="muted">Unable to load JSON files. Run <code>python src/generate_data.py</code>,
      <code>python src/intelligence.py</code>, and <code>python src/handoff.py</code> first,
      then serve via a local web server or Hostinger.</p>
    `;
  }
}

function renderKPIs(blocks, brief) {
  const affectedBlocks = blocks.filter((b) => b.affected_by_away_change);
  const missedRegulars = affectedBlocks.reduce(
    (sum, b) => sum + b.non_sc_regulars_8plus,
    0
  );
  const companionGroups = affectedBlocks.reduce(
    (sum, b) => sum + b.companion_groups_count,
    0
  );
  const peakWait = Math.max(
    ...blocks.map((b) => b.est_ht_womens_queue_wait_mins)
  );
  const rivalCount =
    brief.crm_inputs?.audience_hygiene_and_bot_flagging?.count ?? 0;
  const groupOptIns =
    brief.crm_inputs?.supporter_group_referral_list?.opted_in_supporters_count ??
    0;

  document.getElementById("kpi-missed-regulars").textContent = missedRegulars;
  document.getElementById("kpi-companion-groups").textContent = companionGroups;
  document.getElementById("kpi-womens-wait").textContent = `${peakWait.toFixed(1)} mins`;
  document.getElementById("kpi-rival-buyers").textContent = rivalCount;
  document.getElementById("kpi-group-optins").textContent = groupOptIns;
}

function renderBlocksTable(blocks) {
  const standFilter = document.getElementById("stand-filter").value;
  const affectedOnly = document.getElementById("affected-only").checked;

  const filtered = blocks.filter((b) => {
    const matchesStand = standFilter === "ALL" || b.stand === standFilter;
    const matchesAffected = !affectedOnly || b.affected_by_away_change;
    return matchesStand && matchesAffected;
  });

  const tbody = document.querySelector("#blocks-table tbody");
  tbody.innerHTML = filtered
    .map((b) => {
      const pressureClass =
        b.facility_pressure_level === "High"
          ? "badge-high"
          : b.facility_pressure_level === "Moderate"
          ? "badge-mod"
          : "badge-low";

      return `
        <tr class="${b.affected_by_away_change ? "row-highlight" : ""}">
          <td><strong>${b.block_id}</strong></td>
          <td>${b.stand} (${b.tier_level})</td>
          <td>${b.avg_season_card_attendance.toFixed(1)}</td>
          <td><strong>${b.non_sc_regulars_8plus}</strong></td>
          <td>${b.companion_groups_count}</td>
          <td>${b.roof_coverage} / ${b.safe_standing ? "Safe Standing" : "Seated"}</td>
          <td>${b.relocation_tradeoff_note}</td>
          <td>${b.womens_cubicles_nominal} / ${b.womens_cubicles_effective}</td>
          <td><span class="badge ${pressureClass}">${b.est_ht_womens_queue_wait_mins.toFixed(1)}m (${b.facility_pressure_level})</span></td>
          <td>${b.recommended_mitigation}</td>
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
        <td><strong>${s.behavioural_segment}</strong></td>
        <td>${s.membership_tier}</td>
        <td>${s.supporter_count}</td>
        <td>${s.avg_matches_attended.toFixed(1)}</td>
        <td>${s.avg_consultation_weight.toFixed(2)}</td>
        <td>${s.supporter_group_opt_ins}</td>
      </tr>
    `
    )
    .join("");
}

function renderBrief(brief) {
  const container = document.getElementById("brief-panel");
  const c = brief.crm_inputs.consultation_outreach;
  const h = brief.crm_inputs.audience_hygiene_and_bot_flagging;
  const g = brief.crm_inputs.supporter_group_referral_list;

  container.innerHTML = `
    <div class="brief-item">
      <h3>Consultation Outreach Input</h3>
      <p><strong>Cohort:</strong> ${c.target_cohort}</p>
      <p><strong>Action:</strong> ${c.recommended_crm_input_action}</p>
      <p><strong>Measurement:</strong> ${c.measurement_guardrail}</p>
    </div>
    <div class="brief-item">
      <h3>Audience Hygiene (One-Fixture Rival Pattern)</h3>
      <p><strong>Identified:</strong> ${h.count} accounts (${h.cohort})</p>
      <p><strong>Action:</strong> ${h.recommended_crm_input_action}</p>
    </div>
    <div class="brief-item">
      <h3>GDPR-Gated Supporter Group Handoff</h3>
      <p><strong>Consent Gate:</strong> ${g.consent_gate}</p>
      <p><strong>Verified Opt-Ins:</strong> ${g.opted_in_supporters_count} supporters (${g.export_file})</p>
    </div>
  `;
}

document
  .getElementById("stand-filter")
  .addEventListener("change", () => renderBlocksTable(blocksData));
document
  .getElementById("affected-only")
  .addEventListener("change", () => renderBlocksTable(blocksData));

loadDashboard();