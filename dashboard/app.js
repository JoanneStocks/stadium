async function loadDashboard() {
    try {
      const [blocksRes, segmentsRes, briefRes] = await Promise.all([
        fetch("web-data/block_intelligence.json"),
        fetch("web-data/segment_summary.json"),
        fetch("web-data/crm_activation_brief.json"),
      ]);
  
      const blocks = await blocksRes.json();
      const segments = await segmentsRes.json();
      const brief = await briefRes.json();
  
      renderKpis(blocks, brief);
      renderSegments(segments);
      renderBrief(brief);
  
      const standFilter = document.getElementById("stand-filter");
      const affectedToggle = document.getElementById("affected-only-toggle");
  
      const updateBlocksView = () => {
        const selectedStand = standFilter.value;
        const affectedOnly = affectedToggle.checked;
        const filtered = blocks.filter((b) => {
          const standMatch = selectedStand === "ALL" || b.stand === selectedStand;
          const affectedMatch = !affectedOnly || Boolean(b.is_away_change_affected);
          return standMatch && affectedMatch;
        });
        renderBlocks(filtered);
      };
  
      standFilter.addEventListener("change", updateBlocksView);
      affectedToggle.addEventListener("change", updateBlocksView);
      updateBlocksView();
    } catch (err) {
      console.error("Failed to load dashboard JSON files:", err);
      document.getElementById("brief-container").innerHTML =
        "<p>Unable to load JSON files. Run <code>python src/generate_data.py</code>, <code>python src/intelligence.py</code>, and <code>python src/handoff.py</code> first, then serve via a local web server or Hostinger.</p>";
    }
  }
  
  function renderKpis(blocks, brief) {
    const consult = brief.consultation_handoff || {};
    const hygiene = brief.audience_hygiene_handoff || {};
    const referrals = brief.supporter_group_referrals || {};
  
    const maxWait = blocks.reduce(
      (max, b) => Math.max(max, Number(b.ht_womens_est_wait_mins || 0)),
      0
    );
  
    document.getElementById("kpi-blind-spot").textContent =
      consult.estimated_missed_supporters_if_season_card_only ?? "0";
    document.getElementById("kpi-companion-groups").textContent =
      consult.recurring_companion_groups_to_preserve ?? "0";
    document.getElementById("kpi-peak-wait").textContent = `${maxWait.toFixed(1)} mins`;
    document.getElementById("kpi-rival-buyers").textContent = hygiene.count ?? "0";
    document.getElementById("kpi-consented-referrals").textContent =
      referrals.opted_in_records_exported ?? "0";
  }
  
  function renderBlocks(blocks) {
    const tbody = document.querySelector("#blocks-table tbody");
    tbody.innerHTML = "";
  
    blocks.forEach((b) => {
      const tr = document.createElement("tr");
  
      const shelterBadge = b.roof_covered
        ? `<span class="pill pill-ok">Covered</span>`
        : `<span class="pill pill-alert">Uncovered</span>`;
      const standingNote = b.safe_standing ? " · Safe Standing" : "";
  
      let relocNote = "No relocation proposed";
      if (b.proposed_relocation_block) {
        relocNote = `Move to <strong>${b.proposed_relocation_block}</strong>`;
        if (b.relocation_loses_roof_cover) {
          relocNote += ` <span class="pill pill-alert">Loses Roof &amp; Front-Row Sightline</span>`;
        }
      }
  
      const waitMins = Number(b.ht_womens_est_wait_mins || 0);
      const waitBadge = b.needs_portable_womens_relief
        ? `<span class="pill pill-alert">${waitMins.toFixed(1)} mins (High)</span>`
        : `<span class="pill pill-ok">${waitMins.toFixed(1)} mins</span>`;
  
      tr.innerHTML = `
        <td><strong>${b.block_id}</strong></td>
        <td>${b.stand}<br><small>${b.tier_level} Tier</small></td>
        <td>${Number(b.avg_season_card_attendees).toFixed(1)}</td>
        <td><strong>${b.consultation_blind_spot_gap}</strong></td>
        <td>${b.hidden_regular_companion_groups}</td>
        <td>${shelterBadge}${standingNote}</td>
        <td>${relocNote}</td>
        <td>${b.concourse_womens_cubicles} nominal / ${Number(b.effective_womens_cubicles).toFixed(1)} eff.</td>
        <td>${waitBadge}</td>
        <td>${b.portable_unit_candidate}</td>
      `;
      tbody.appendChild(tr);
    });
  }
  
  function renderSegments(segments) {
    const tbody = document.querySelector("#segments-table tbody");
    tbody.innerHTML = "";
  
    const sorted = [...segments].sort((a, b) => b.supporters - a.supporters);
    sorted.forEach((s) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><code>${s.supporter_segment}</code></td>
        <td>${s.membership_tier}</td>
        <td>${s.supporters}</td>
        <td>${Number(s.avg_matches).toFixed(1)}</td>
        <td>${Number(s.avg_consultation_weight).toFixed(2)}</td>
        <td>${s.opt_in_group_referrals}</td>
      `;
      tbody.appendChild(tr);
    });
  }
  
  function renderBrief(brief) {
    const container = document.getElementById("brief-container");
    const c = brief.consultation_handoff;
    const h = brief.audience_hygiene_handoff;
    const f = brief.facility_and_matchday_handoff;
    const r = brief.supporter_group_referrals;
    const basePath = window.location.pathname.includes("/dashboard")
      ? "/dashboard/web-data"
      : "web-data";

    const [blocksRes, segmentsRes, briefRes] = await Promise.all([
      fetch(`${basePath}/block_intelligence.json`),
      fetch(`${basePath}/segment_summary.json`),
      fetch(`${basePath}/crm_activation_brief.json`),
    ]);
  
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
        <h3>Matchday Facility &amp; Gate Mitigation Input</h3>
        <p><strong>Action:</strong> ${f.recommended_operations_and_crm_input}</p>
      </div>
      <div class="brief-item">
        <h3>Consent-Gated Supporter Group Referrals</h3>
        <p><strong>Verified Opt-Ins:</strong> ${r.opted_in_records_exported} records ready for affiliated supporter group introductions (women's, Pride, DSA, inclusion networks).</p>
      </div>
    `;
  }
  
  loadDashboard();