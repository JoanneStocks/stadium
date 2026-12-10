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
      throw new Error(
        `JSON fetch failed (blocks=${blocksRes.status}, segments=${segmentsRes.status}, brief=${briefRes.status})`
      );
    }

    blocksData = await blocksRes.json();
    segmentsData = await segmentsRes.json();
    briefData = await briefRes.json();

    renderKPIs(blocksData, briefData);
    renderBlocksTable(blocksData);
    renderSegmentsTable(segmentsData);
    renderBrief(briefData);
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
  const affectedBlocks = blocks.filter((b) => b.affected_by_away_change);
  const missedRegulars = affectedBlocks.reduce(
    (sum, b) => sum + (b.hidden_regular_supporters ?? 0),
    0
  );
  const companionGroups = affectedBlocks.reduce(
    (sum, b) => sum + (b.hidden_regular_companion_groups ?? 0),
    0
  );
  const peakWait = Math.max(
    ...blocks.map((b) => b.ht_womens_est_wait_mins ?? 0)
  );
  const rivalCount =
    brief.crm_inputs?.audience_hygiene_and_bot_flagging?.count ??
    blocks.reduce((sum, b) => sum + (b.single_fixture_rival_buyers ?? 0), 0);
  const groupOptIns =
    brief.crm_inputs?.supporter_group_referral_list?.opted_in_supporters_count ??
    0;

  const setKPI = (ids, val) => {
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = val;
        return;
      }
    }
  };
  setKPI(["kpi-overlooked-regulars", "kpi-missed-regulars"], missedRegulars);
  setKPI(["kpi-companion-groups"], companionGroups);
  setKPI(["kpi-peak-wait", "kpi-womens-wait"], `${peakWait.toFixed(1)} mins`);
  setKPI(["kpi-rival-buyers"], rivalCount);
  setKPI(["kpi-consented-referrals", "kpi-group-optins"], groupOptIns);
}

function renderBlocksTable(blocks) {
  const standFilter = document.getElementById("stand-filter").value;
  const affectedEl = document.getElementById("affected-only-toggle") || document.getElementById("affected-only");
  const affectedOnly = affectedEl ? affectedEl.checked : false;

  const filtered = blocks.filter((b) => {
    const matchesStand = standFilter === "ALL" || b.stand === standFilter;
    const matchesAffected = !affectedOnly || b.affected_by_away_change;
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
        <tr class="${b.affected_by_away_change ? "row-highlight" : ""}">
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
        <td><strong>${s.supporter_segment}</strong></td>
        <td>${s.membership_tier}</td>
        <td>${s.supporters}</td>
        <td>${(s.avg_matches ?? 0).toFixed(1)}</td>
        <td>${(s.avg_consultation_weight ?? 0).toFixed(2)}</td>
        <td>${s.opt_in_group_referrals}</td>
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

  const consentGate = g.consent_gate || "Explicit opt-in required prior to handoff";
  const optedInCount = g.opted_in_supporters_count ?? 0;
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
  `;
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
    const affectedCount = sb.filter(
      (b) => b.affected_by_away_change ?? b.away_change_affected
    ).length;
    return { stand, capacity, avgWait, affectedCount, blocks: sb };
  });

  const activeStats =
    standChartSelected === "All Stands"
      ? standStats
      : standStats.filter((s) => s.stand === standChartSelected);

  const summaryCapacity = activeStats.reduce((sum, s) => sum + s.capacity, 0);
  const summaryAvgWait = activeStats.length
    ? activeStats.reduce((sum, s) => sum + s.avgWait, 0) / activeStats.length
    : 0;

  const readout = document.getElementById("stand-chart-readout");
  if (readout) {
    readout.textContent =
      standChartMetric === "seats"
        ? `Seat Capacity · ${summaryCapacity.toLocaleString()} total seats`
        : `Avg HT Women's Wait · ${summaryAvgWait.toFixed(1)} min avg`;
  }

  const noteText =
    standChartSelected === "North River Stand"
      ? "North River Stand experiences elevated half-time queue wait times and roof-cover changes on upper blocks. Select another stand or All Stands to compare."
      : standChartSelected === "All Stands"
      ? "North River Stand experiences elevated half-time queue wait times due to facility pressure. Select individual stands below to inspect metrics."
      : `${standChartSelected}: ${activeStats[0]?.blocks?.length ?? 0} blocks · ${
          activeStats[0]?.affectedCount ?? 0
        } away-change affected.`;

  const pills = ["All Stands", ...standNames].map((label) => {
    const shortLabel = label.replace(/ Stand$/i, "");
    const active = standChartSelected === label;
    return `<button type="button" class="stand-pill-btn" data-stand="${label}" style="padding:7px 14px;border-radius:999px;border:1px solid ${
      active ? "#2563eb" : "#e5e7eb"
    };background:${active ? "#eff6ff" : "#f3f4f6"};color:${
      active ? "#111827" : "#374151"
    };font-weight:${active ? "600" : "500"};cursor:pointer;font-size:0.85rem;">${shortLabel}</button>`;
  });

  const maxMetric = Math.max(
    0.1,
    ...standStats.map((s) =>
      standChartMetric === "seats" ? s.capacity : s.avgWait
    )
  );

  const bars = standStats
    .map((s) => {
      const val = standChartMetric === "seats" ? s.capacity : s.avgWait;
      const pct = Math.max(4, Math.min(100, Math.round((val / maxMetric) * 100)));
      const dimmed =
        standChartSelected !== "All Stands" && standChartSelected !== s.stand;
      const formattedVal =
        standChartMetric === "seats"
          ? s.capacity.toLocaleString()
          : `${s.avgWait.toFixed(1)}m`;

      return `
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;flex:1;min-width:72px;opacity:${
          dimmed ? "0.45" : "1"
        };">
          <span style="font-size:0.75rem;font-variant-numeric:tabular-nums;color:#4b5563;">${formattedVal}</span>
          <div style="width:100%;height:190px;display:flex;align-items:flex-end;justify-content:center;border-bottom:1px solid #e5e7eb;padding-bottom:2px;">
            <div style="width:42px;height:${pct}%;background:#1d63ed;border-radius:10px 10px 0 0;transition:height 0.2s ease;"></div>
          </div>
          <span style="font-size:0.8rem;color:#1f2937;text-align:center;">${s.stand}</span>
        </div>
      `;
    })
    .join("");

  container.innerHTML = `
    <div style="background:#f5f6f8;border-radius:14px;padding:16px 18px;margin-bottom:16px;">
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding-bottom:12px;border-bottom:1px solid #e5e7eb;">
        <div>
          <div style="font-size:0.7rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">SELECTED STAND</div>
          <div style="font-size:1.35rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${standChartSelected}</div>
        </div>
        <div>
          <div style="font-size:0.7rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">AVG HT WAIT</div>
          <div style="font-size:1.35rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${summaryAvgWait.toFixed(
            1
          )} min</div>
        </div>
        <div>
          <div style="font-size:0.7rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">TOTAL CAPACITY</div>
          <div style="font-size:1.35rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#111827;margin-top:2px;">${summaryCapacity.toLocaleString()}</div>
        </div>
      </div>
      <p style="margin:10px 0 0;font-size:0.875rem;color:#4b5563;line-height:1.45;">${noteText}</p>
    </div>

    <div style="font-size:0.7rem;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:8px;">SELECT METRIC</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;background:#f3f4f6;border-radius:999px;padding:3px;margin-bottom:16px;">
      <button type="button" data-metric="wait" style="padding:9px 14px;border-radius:999px;border:${
        standChartMetric === "wait" ? "1.5px solid #2563eb" : "1.5px solid transparent"
      };background:${
    standChartMetric === "wait" ? "#ffffff" : "transparent"
  };color:#111827;font-weight:${
    standChartMetric === "wait" ? "600" : "500"
  };cursor:pointer;font-size:0.9rem;">Avg HT Women's Wait</button>
      <button type="button" data-metric="seats" style="padding:9px 14px;border-radius:999px;border:${
        standChartMetric === "seats" ? "1.5px solid #2563eb" : "1.5px solid transparent"
      };background:${
    standChartMetric === "seats" ? "#ffffff" : "transparent"
  };color:#111827;font-weight:${
    standChartMetric === "seats" ? "600" : "500"
  };cursor:pointer;font-size:0.9rem;">Seat Capacity</button>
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

function renderSegmentChart(segments) {
  const container = document.getElementById("segment-bar-chart");
  if (!container) return;

  const list = Array.isArray(segments) ? segments : [];
  const grouped = new Map();

  for (const s of list) {
    const label = s.supporter_segment || s.segment || "Unknown";
    const count = Number(s.supporters ?? s.count ?? 0) || 0;
    grouped.set(label, (grouped.get(label) || 0) + count);
  }

  const rows = Array.from(grouped.entries())
    .map(([label, supporters]) => ({ label, supporters }))
    .sort((a, b) => b.supporters - a.supporters);
  const maxVal = Math.max(1, ...rows.map((r) => r.supporters));

  const readout = document.getElementById("segment-chart-readout");
  if (readout) {
    readout.textContent = rows.length
      ? `${rows.reduce((s, r) => s + r.supporters, 0).toLocaleString()} supporters across ${rows.length} segments`
      : "No segment data";
  }

  if (!rows.length) {
    container.innerHTML = '<p class="muted">No segment data available.</p>';
    return;
  }

  container.innerHTML = rows
    .map((r) => {
      const pct = Math.max(2, Math.round((r.supporters / maxVal) * 100));
      return `
        <div class="bar-row" style="display:grid;grid-template-columns:170px 1fr auto;gap:10px;align-items:center;margin:8px 0;">
          <span class="bar-label" style="font-size:0.875rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.label}</span>
          <div class="bar-track" style="background:rgba(148,163,184,0.2);border-radius:4px;height:14px;overflow:hidden;">
            <div class="bar-fill" style="width:${pct}%;height:100%;background:#15803d;border-radius:4px;"></div>
          </div>
          <span class="bar-value" style="font-size:0.85rem;font-variant-numeric:tabular-nums;">${r.supporters.toLocaleString()}</span>
        </div>
      `;
    })
    .join("");
}

document.addEventListener("DOMContentLoaded", () => {
  document
    .getElementById("stand-filter")
    ?.addEventListener("change", () => { renderBlocksTable(blocksData); renderStandChart(blocksData); });
  document
    .getElementById("affected-only")
    ?.addEventListener("change", () => { renderBlocksTable(blocksData); renderStandChart(blocksData); });

  loadDashboard();
});