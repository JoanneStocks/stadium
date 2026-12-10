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
  renderStandChart(blocksData);
  renderSegmentChart(segmentsData);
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
  const standFilter = document.getElementById("stand-filter")?.value ?? "ALL";
  const standLabel = standFilter === "ALL" ? "All Stands" : standFilter;
  const scopedBlocks = getFilteredBlocks(blocks);
  const affectedBlocks = scopedBlocks.filter((b) => Boolean(b.is_away_change_affected));

  const regularSource = scopedBlocks;
  const overlookedRegulars = regularSource.reduce(
    (sum, b) => sum + Number(b.hidden_regular_supporters ?? 0),
    0
  );
  const companionGroups = regularSource.reduce(
    (sum, b) => sum + Number(b.hidden_regular_companion_groups ?? 0),
    0
  );

  const waitSource = scopedBlocks.length ? scopedBlocks : blocks;
  const validWaits = waitSource
    .map((b) => ({ wait: Number(b.ht_womens_est_wait_mins), blockId: b.block_id ?? "", stand: b.stand ?? "" }))
    .filter((x) => Number.isFinite(x.wait));
  const avgWait = validWaits.length
    ? validWaits.reduce((sum, x) => sum + x.wait, 0) / validWaits.length
    : 0;
  const peakBlock = validWaits.reduce(
    (best, x) => (!best || x.wait > best.wait ? x : best),
    null
  );

  const standRivalCount = scopedBlocks.reduce(
    (sum, b) => sum + Number(b.single_fixture_rival_buyers ?? 0),
    0
  );
  const briefRivalCount =
    brief?.audience_hygiene_handoff?.count ??
    brief?.crm_inputs?.audience_hygiene_and_bot_flagging?.count ??
    0;
  const rivalCount = standFilter === "ALL" ? briefRivalCount : standRivalCount;

  const groupOptIns =
    brief?.supporter_group_referrals?.opted_in_records_exported ??
    brief?.supporter_group_referrals?.opted_in_supporters_count ??
    brief?.supporter_group_referrals?.count ??
    0;

  const cards = Array.from(document.querySelectorAll("#kpi-grid .kpi-card"));
  const setCard = (card, title, detail) => {
    if (!card) return;
    const labelEl = card.querySelector(".kpi-label");
    const detailEl = card.querySelector(".kpi-detail");
    if (labelEl) labelEl.textContent = title;
    if (detailEl) detailEl.textContent = detail;
  };

  setCard(
    cards[0],
    standFilter === "ALL"
      ? "Missed Regulars (8+)"
      : `Missed Regulars (8+ in ${standLabel})`,
    standFilter === "ALL"
      ? "8+ match buyers without Season Cards across stands"
      : `8+ match buyers without Season Cards in ${standLabel}`
  );

  setCard(
    cards[1],
    standFilter === "ALL"
      ? "Companion Groups at Risk"
      : `Companion Groups (${standLabel})`,
    standFilter === "ALL"
      ? "Linked matchday groups across stands"
      : `Linked matchday groups in ${standLabel}`
  );

  setCard(
    cards[2],
    standFilter === "ALL"
      ? "Avg HT Women's Queue Wait"
      : `Avg HT Women's Wait (${standLabel})`,
    peakBlock?.blockId
      ? `Peak ${peakBlock.wait.toFixed(1)} mins in ${peakBlock.blockId}`
      : "Average half-time concourse queue"
  );

  setCard(
    cards[3],
    standFilter === "ALL"
      ? "Recurring Single-Fixture Buyers"
      : `Single-Fixture Buyers (${standLabel})`,
    standFilter === "ALL"
      ? "Flagged for repeat-season single-team monitoring"
      : `1-match buyers flagged in ${standLabel}`
  );

  setCard(
    cards[4],
    "Fan Group Opt-Ins",
    standFilter === "ALL"
      ? "Supporters opted in to affiliated fan group updates"
      : "Stadium-wide opt-in count for fan group updates"
  );

  document.getElementById("kpi-overlooked-regulars").textContent = overlookedRegulars;
  document.getElementById("kpi-companion-groups").textContent = companionGroups;
  document.getElementById("kpi-peak-wait").textContent = `${avgWait.toFixed(1)} mins`;
  document.getElementById("kpi-rival-buyers").textContent = rivalCount;
  document.getElementById("kpi-consented-referrals").textContent = groupOptIns;

  const totalStadiumCap = blocks.reduce((sum, b) => sum + Number(b.capacity ?? 0), 0);
  const scopedCap = scopedBlocks.reduce((sum, b) => sum + Number(b.capacity ?? 0), 0);
  const capLabelEl = document.getElementById("capacity-label");
  const capValueEl = document.getElementById("capacity-value");
  const capDetailEl = document.getElementById("capacity-detail");
  if (capLabelEl && capValueEl && capDetailEl) {
    if (standFilter === "ALL") {
      capLabelEl.textContent = "Total Stadium Sample Capacity";
      capValueEl.textContent = `${totalStadiumCap.toLocaleString()} seats`;
      capDetailEl.textContent = `North 1,000 · South 1,000 · East 2,000 · West 2,000 (${groupOptIns.toLocaleString()} fan-group opt-ins)`;
    } else {
      const sharePct = totalStadiumCap > 0 ? Math.round((scopedCap / totalStadiumCap) * 100) : 0;
      capLabelEl.textContent = `${standLabel} Capacity`;
      capValueEl.textContent = `${scopedCap.toLocaleString()} seats (${sharePct}% of ${totalStadiumCap.toLocaleString()})`;
      capDetailEl.textContent = `Stadium total: ${totalStadiumCap.toLocaleString()} seats · ${groupOptIns.toLocaleString()} fan-group opt-ins across stadium`;
    }
  }

}

function renderBlocksTable(blocks) {
  const filtered = getFilteredBlocks(blocks);
  const tbody = document.querySelector("#blocks-table tbody");
  tbody.innerHTML = filtered
    .map((b) => {
      const scAvg = Number(b.avg_season_card_attendees ?? 0);
      const overlookedCount = Number(b.hidden_regular_supporters ?? 0);
      const groupsCount = Number(b.hidden_regular_companion_groups ?? 0);
      const roofLabel = b.roof_covered ? "Covered" : "Uncovered";
      const seatingLabel = b.safe_standing ? "Safe Standing" : "Seated";
      const relocTarget = b.proposed_relocation_block ?? "None";
      const relocNote = b.relocation_loses_roof_cover
        ? `${relocTarget} (loses roof cover)`
        : relocTarget;
      const cubiclesTotal = Math.round(Number(b.concourse_womens_cubicles ?? 0));
      const cubiclesWorking = Math.round(Number(b.effective_womens_cubicles ?? 0));
      const waitMins = Number(b.ht_womens_est_wait_mins ?? 0);
      const pressureLevel =
        waitMins >= 4.5
          ? "High"
          : waitMins >= 2.5
          ? "Moderate"
          : "Low";
      const pressureClass =
        pressureLevel === "High"
          ? "badge-high"
          : pressureLevel === "Moderate"
          ? "badge-mod"
          : "badge-low";
      const portaloo =
        waitMins < 1.0 ? "None Required" : (b.portable_unit_candidate ?? "None Required");

      return `
        <tr class="${b.is_away_change_affected ? "row-highlight" : ""}">
          <td><strong>${b.block_id}</strong></td>
          <td>${b.stand} (${b.tier_level})</td>
          <td>${scAvg.toFixed(1)}</td>
          <td><strong>${overlookedCount}</strong></td>
          <td>${groupsCount}</td>
          <td>${roofLabel} / ${seatingLabel}</td>
          <td>${relocNote}</td>
          <td>${cubiclesTotal} / ${cubiclesWorking}</td>
          <td><span class="badge ${pressureClass}">${waitMins.toFixed(1)}m (${pressureLevel})</span></td>
          <td>${portaloo}</td>
        </tr>
      `;
    })
    .join("");
}

function renderSegmentsTable(segments) {
  const segmentLabels = {
    season_card_holder: "Season Card Holder",
    non_season_card_regular: "Regular Match Buyer (8+)",
    home_supporter: "Home Supporter",
    recurring_single_fixture: "Recurring Single Fixture",
    international: "International",
    single_or_rare_buyer: "Single-Match Buyer (Basic)",
  };
  const tbody = document.querySelector("#segments-table tbody");
  tbody.innerHTML = segments
    .map(
      (s) => `
      <tr>
        <td><strong>${segmentLabels[s.supporter_segment] ?? s.supporter_segment}</strong></td>
        <td>${s.membership_tier}</td>
        <td>${s.supporters}</td>
        <td>${(s.avg_matches ?? 0).toFixed(1)}</td>
        <td>${s.opt_in_group_referrals}</td>
      </tr>
    `
    )
    .join("");
}

function renderBrief(brief) {
  const container = document.getElementById("brief-panel");
  const c = brief.consultation_handoff ?? {};
  const h = brief.audience_hygiene_handoff ?? {};
  const g = brief.supporter_group_referrals ?? {};
  const optIns = g.opted_in_records_exported ?? g.opted_in_supporters_count ?? g.count ?? 0;
  const exportFile = g.export_file ?? "briefs/supporter_group_referrals_opted_in.csv";
  const roofBlocks = Array.isArray(c.blocks_losing_roof_cover_under_proposal)
    ? c.blocks_losing_roof_cover_under_proposal.join(", ")
    : "";

  container.innerHTML = `
    <div class="brief-item">
      <h3>Consultation Outreach</h3>
      <p><strong>Group:</strong> Match-by-match regulars (8+ games) without a Season Card in away-affected upper blocks</p>
      ${roofBlocks ? `<p><strong>Blocks Losing Roof Cover:</strong> ${roofBlocks}</p>` : ""}
      <p><strong>Action:</strong> Include 8+ match regulars and their linked seating groups in consultation outreach; ask about roof cover, standing/sightlines, and sitting together.</p>
    </div>
    <div class="brief-item">
      <h3>Single-Team Fixture Monitoring</h3>
      <p><strong>Flagged:</strong> ${h.count ?? 0} basic-tier accounts (1-match opponent pattern)</p>
      <p><strong>Action:</strong> Flag for monitoring repeat-season single-team purchases and keep home-stand relocation outreach focused on regular home ticket buyers.</p>
    </div>
    <div class="brief-item">
      <h3>Affiliated Fan Group Interest</h3>
      <p><strong>Opted-In Supporters:</strong> ${optIns} supporters who opted in to hear about affiliated fan groups (${exportFile})</p>
    </div>
  `;
}

function handleFilterChange() {
  renderKPIs(blocksData, briefData);
  renderBlocksTable(blocksData);
  renderStandChart(blocksData);
  renderSegmentChart(segmentsData);
}

document.addEventListener("DOMContentLoaded", () => {
  const standEl = document.getElementById("stand-filter");
  const affectedEl =
    document.getElementById("affected-only-toggle") ||
    document.getElementById("affected-only");

  standEl?.addEventListener("change", handleFilterChange);
  affectedEl?.addEventListener("change", handleFilterChange);

  loadDashboard();
});


let activeStandMetric = "capacity";
let activeSegMetric = "supporters";

function renderStandChart(blocks) {
  const container = document.getElementById("stand-bar-chart");
  const readout = document.getElementById("stand-chart-readout");
  if (!container) return;

  const selectedStand = document.getElementById("stand-filter")?.value ?? "ALL";
  const standMap = new Map();

  for (const b of blocks ?? []) {
    const stand = b.stand ?? "Unknown";
    if (!standMap.has(stand)) {
      standMap.set(stand, {
        stand,
        capacity: 0,
        regulars: 0,
        waits: [],
        blocks: 0,
      });
    }
    const item = standMap.get(stand);
    item.capacity += Number(b.capacity ?? 0);
    item.regulars += Number(b.hidden_regular_supporters ?? 0);
    if (typeof b.ht_womens_est_wait_mins === "number") {
      item.waits.push(b.ht_womens_est_wait_mins);
    }
    item.blocks += 1;
  }

  const rows = Array.from(standMap.values()).map((r) => ({
    ...r,
    avgWait: r.waits.length ? Number((r.waits.reduce((a, b) => a + b, 0) / r.waits.length).toFixed(1)) : 0,
  }));

  if (!rows.length) {
    container.innerHTML = `<p class="muted">No stand rows available.</p>`;
    return;
  }

  const getValue = (r) =>
    activeStandMetric === "wait" ? r.avgWait : activeStandMetric === "regulars" ? r.regulars : r.capacity;

  const maxVal = Math.max(...rows.map(getValue), 1);

  container.innerHTML = rows
    .map((r) => {
      const val = getValue(r);
      const pct = Math.max(4, Math.round((val / maxVal) * 100));
      const valLabel =
        activeStandMetric === "wait"
          ? `${r.avgWait.toFixed(1)} mins`
          : activeStandMetric === "regulars"
          ? `${r.regulars.toLocaleString()} regulars`
          : `${r.capacity.toLocaleString()} seats`;
      const isHighWait = activeStandMetric === "wait" && r.avgWait >= 4.2;
      const fillColor = isHighWait ? "#b81d24" : "#1f4e3d";
      const selectedClass = selectedStand !== "ALL" && selectedStand === r.stand ? "is-selected" : "";

      return `
        <div class="bar-item ${selectedClass}"
             data-stand="${r.stand}"
             data-info="${r.stand}: ${r.capacity.toLocaleString()} seats · Avg HT wait ${r.avgWait.toFixed(1)}m · ${r.regulars.toLocaleString()} missed regulars (8+)"
             style="cursor:pointer;">
          <div class="bar-header">
            <strong>${r.stand}</strong>
            <span>${valLabel}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${pct}%; background:${fillColor};"></div>
          </div>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll(".bar-item").forEach((el) => {
    el.addEventListener("mouseenter", () => {
      if (readout) readout.textContent = el.dataset.info ?? "";
    });
    el.addEventListener("click", () => {
      const standSelect = document.getElementById("stand-filter");
      if (!standSelect) return;
      const clicked = el.dataset.stand;
      standSelect.value = standSelect.value === clicked ? "ALL" : clicked;
      handleFilterChange();
    });
  });
}


function formatSegmentLabel(raw) {
  if (!raw) return "unknown";
  const labels = {
    season_card_holder: "Season Card Holder",
    non_season_card_regular: "Regular Match Buyer (8+)",
    home_supporter: "Home Supporter",
    recurring_single_fixture: "Recurring Single Fixture",
    single_or_rare_buyer: "Single-Match Buyer (Basic)",
    international: "International",
  };
  return labels[raw] ?? String(raw).replaceAll("_", " ");
}

function renderSegmentChart(segments) {
  const container = document.getElementById("segment-bar-chart");
  const readout = document.getElementById("segment-chart-readout");
  if (!container) return;

  const segMap = new Map();
  for (const s of segments ?? []) {
    const key = s.supporter_segment ?? "unknown";
    if (!segMap.has(key)) {
      segMap.set(key, {
        segment: key,
        supporters: 0,
        optIns: 0,
        weightedMatches: 0,
      });
    }
    const g = segMap.get(key);
    const cnt = Number(s.supporters ?? 0);
    g.supporters += cnt;
    g.optIns += Number(s.opt_in_group_referrals ?? 0);
    g.weightedMatches += cnt * Number(s.avg_matches ?? 0);
  }

  const rows = Array.from(segMap.values())
    .map((g) => ({
      ...g,
      avgMatches: g.supporters > 0 ? Number((g.weightedMatches / g.supporters).toFixed(1)) : 0,
    }))
    .sort((a, b) => {
      if (activeSegMetric === "opt_ins") return b.optIns - a.optIns;
      if (activeSegMetric === "avg_matches") return b.avgMatches - a.avgMatches;
      return b.supporters - a.supporters;
    });

  if (!rows.length) {
    container.innerHTML = `<p class="muted">No segment data available.</p>`;
    return;
  }

  const getVal = (r) =>
    activeSegMetric === "opt_ins" ? r.optIns : activeSegMetric === "avg_matches" ? r.avgMatches : r.supporters;

  const maxVal = Math.max(...rows.map(getVal), 1);

  container.innerHTML = rows
    .map((r) => {
      const val = getVal(r);
      const pct = Math.max(4, Math.round((val / maxVal) * 100));
      const label = formatSegmentLabel(r.segment);
      const valText =
        activeSegMetric === "opt_ins"
          ? `${r.optIns.toLocaleString()} opt-ins`
          : activeSegMetric === "avg_matches"
          ? `${r.avgMatches.toFixed(1)} matches`
          : `${r.supporters.toLocaleString()} supporters`;

      return `
        <div class="bar-item"
             data-info="${label}: ${r.supporters.toLocaleString()} supporters · ${r.avgMatches.toFixed(1)} avg matches · ${r.optIns.toLocaleString()} fan-group opt-ins">
          <div class="bar-header">
            <strong>${label}</strong>
            <span>${valText}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${pct}%; background:${activeSegMetric === "opt_ins" ? "#1d4ed8" : "#1f4e3d"};"></div>
          </div>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll(".bar-item").forEach((el) => {
    el.addEventListener("mouseenter", () => {
      if (readout) readout.textContent = el.dataset.info ?? "";
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-stand-metric]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-stand-metric]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeStandMetric = btn.dataset.standMetric;
      renderStandChart(blocksData);
    });
  });

  document.querySelectorAll(".seg-pill[data-seg-metric]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".seg-pill[data-seg-metric]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeSegMetric = btn.dataset.segMetric;
      renderSegmentChart(segmentsData);
    });
  });
});
