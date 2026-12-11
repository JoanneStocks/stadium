# Stadium Supporter & Facility Intelligence Prototype


  <div style="margin-top:10px;">

*Synthetic Stadium Supporter & Facility Intelligence Prototype · Built with Python, SQL/CSV & Static Web UI*

## The Business Case & Problem I Wanted to Solve

<div>
  <a href="https://stadium.joannestocks.com" target="_blank" rel="noopener noreferrer" style="float:right;width:46%;margin:4px 0 12px 18px;text-align:center;text-decoration:none;">
    <img src="assets/dashboard-top.png" alt="Stadium KPIs & Block-Level Consultation Gap" style="width:100%;border:1px solid #d0d7de;border-radius:6px;">
    <span style="display:block;font-size:0.8rem;margin-top:4px;">Click to open live prototype (stadium.joannestocks.com)</span>
  </a>

  <p>When organisations plan seating changes, stand reconfigurations, or facility improvements, consultation and audience segmentation often lean heavily on static account labels—such as who holds a Season Card in a given block or what membership tier sits on a profile. That misses a lot of real-world nuance.</p>

  <p>In practice, a supporter who buys match-by-match across most of a season in a specific upper block—often alongside the same friends or family—can be just as affected by seat or stand changes as a Season Card holder, yet never appear on a season-ticket consultation list. Conversely, a free or Basic account used once a season for a specific high-profile fixture (such as a local resident buying solely when a visiting rival team from their childhood town comes to play) looks very different in behaviour from a committed home regular, and treating both identically can skew consultation weighting or CRM journeys.</p>

  <p>There is also an operational and supporter-experience dimension that rarely gets joined up with audience data. Older stands often come with trade-offs around roof shelter, safe standing, unobstructed sightlines (such as front-row views blocked by goal netting or lower-tier steward and camera operator positioning), and concourse or toilet bottlenecks. Legacy stands can have limited women's toilet facilities with recurring out-of-service issues, creating longer half-time queues than in newer stands. Joining seat and block attributes with attendance helps surface where temporary relief—such as portable units near a nearby gate or fan zone—could ease pressure, alongside an explicit opt-in for supporters who welcome updates from affiliated supporter communities.</p>

  <div style="clear:both;"></div>
</div>

## Alignment with Digital & Data Lead Scope

- **Fan Data & Segmentation:** Joins behavioural match attendance and membership tiers with block-level facility data to identify overlooked non-Season-Card regulars (`551`), linked companion groups (`249`), and single-fixture rival buyers (`295`).
- **Insight & Interactive Reporting:** Provides stand cross-filtering, dynamic KPIs, behavioural segmentation tables/charts, and single-supporter sales-window journey lookups.
- **CRM & Data Activation:** Produces a CRM & Digital Manager decision brief covering consultation targeting, audience hygiene, and GDPR-gated supporter-group handoffs (`1,309` verified opt-ins).

# Stadium Supporter & Facility Intelligence

I built this prototype to explore how behavioural ticketing data, stand and concourse metadata, and consent-first data governance can be used to facilitate supporter consultations, matchday operations, and CRM decision-making more accurate.

> **Prototype & Synthetic Data Notice:** This repository is an illustrative prototype showing examples of the analytical considerations, data joins, and decision outputs that could inform a supporter-intelligence dashboard—not a final production design or a complete picture of everything my dashboards would include or look like in practice. All stadium stands and blocks (`NR-U1`, `NR-U2`, `NR-V1`, `NR-L3`, `NR-L4`, alongside West, East, and South Stands), membership tiers (`Season Card`, `Pro`, `Plus`, `Core`, `Basic`, `Junior`, `International`), fixtures, and supporter records are synthetic and generated deterministically for demonstration purposes, with no live or proprietary club data used.

## The Business Case & Problem I Wanted to Solve

When organisations plan seating changes, stand reconfigurations, or facility improvements, consultation and audience segmentation often lean heavily on static account labels—such as who holds a Season Card in a given block or what membership tier sits on a profile. That misses a lot of real-world nuance.

In practice, a supporter who buys match-by-match across most of a season in a specific upper block—often alongside the same friends or family—can be just as affected by seat or stand changes as a Season Card holder, yet don't appear on a season-ticket consultation list. Conversely, a free or Basic account used once a season for a specific high-profile fixture (such as a local resident buying solely when a visiting rival team from their childhood town comes to play) looks very different in behaviour from a committed home regular, and treating both identically can skew consultation weighting or CRM journeys.

There is also an operational and supporter-experience dimension that rarely gets joined up with audience data. Older stands often come with trade-offs around roof shelter, safe standing, unobstructed sightlines (such as front-row views blocked by goal netting or lower-tier steward and camera operator positioning), and concourse or toilet bottlenecks. Legacy stands can have limited women's toilet facilities with recurring out-of-service issues, creating longer half-time queues than in newer stands. Joining seat and block attributes with attendance helps surface where temporary relief—such as portable units near a nearby gate or fan zone—could ease pressure, alongside an explicit opt-in for supporters who welcome updates from affiliated supporter communities.

## How This Feeds the CRM & Digital Manager

This project is deliberately scoped to the fan intelligence, segmentation logic, measurement guardrails, and decision-handoff layer—the inputs a CRM & Digital Manager needs—rather than building campaign calendars, email/push copy, or marketing automation journeys.

- **Consultation & relocation insight:** Highlights non-season-card regulars (8+ matches) and recurring companion groups in affected upper blocks (`NR-U1`, `NR-U2`, `NR-V1`), alongside shelter and sightline trade-offs when proposed moves point toward uncovered lower-tier blocks (`NR-L3`, `NR-L4`).
- **Audience hygiene signals:** Flags single-fixture Basic rival buyers and low-attendance remote accounts so CRM and consultation workflows can separate one-off fixture demand from regular home supporter engagement.
- **Facility & matchday pressure estimates:** Models half-time women's toilet demand, out-of-service risk, and queue wait times under legacy capacity, pairing high-pressure blocks with nearby gate or fan-zone mitigation alternatives.
- **Handoff briefs & consent-gated referrals:** Exports structured briefs (`briefs/crm_activation_brief.json` and `briefs/crm_activation_brief.md`) with A/B holdout measurement notes for CRM/Digital teams, plus a consent-gated export (`briefs/supporter_group_referrals_opted_in.csv`) limited to supporters where `consent_supporter_groups == True`.

## Live Dashboard & Repository Structure

The live view at `stadium.joannestocks.com` demonstrates one lightweight way of surfacing these outputs for stakeholders; in a production setting, layout, visual hierarchy, and KPI views would be shaped around specific team workflows, BI tooling, and user feedback.

*(Screenshots to be added here once the layout and styling pass is finalised.)*

- `src/generate_data.py` — Generates synthetic 4-stand block metadata, fixtures, supporter profiles/consents, and match-by-match ticket transactions.
- `src/intelligence.py` — Computes supporter segments, consultation weights, block-level consultation gaps, relocation shelter flags, and half-time women's cubicle queue estimates.
- `src/handoff.py` — Builds the CRM & Digital Manager handoff brief and consent-verified supporter-group referral file.
- `dashboard/` — Static web dashboard (`index.html`, `styles.css`, `app.js`) reading pre-generated JSON outputs from `dashboard/web-data/`.

## Key KPIs at a Glance

- **Overlooked Regulars (`kpi-overlooked-regulars`):** Non-season-card supporters attending 8+ home matches in blocks affected by away-allocation changes.
- **Companion Groups at Risk (`kpi-companion-groups`):** Linked multi-seat matchday clusters in affected upper blocks (`NR-U1`, `NR-U2`, `NR-V1`).
- **Peak HT Women's Queue Wait (`kpi-peak-wait`):** Highest estimated half-time women's concourse wait (in minutes) across stadium blocks.
- **Single-Fixture Rival Buyers (`kpi-rival-buyers`):** Basic-tier accounts showing a single-fixture opponent-purchase pattern.
- **Consent-Verified Group Referrals (`kpi-consented-referrals`):** Supporters with explicit opt-in consent (`consent_supporter_groups == True`) for CRM/community handoff.

## Running It Locally

```bash
pip install -r requirements.txt
python src/generate_data.py
python src/intelligence.py
python src/handoff.py
python -m http.server 8000 --directory dashboard
```

## Dashboard Legend & Plain-English Definitions

- **Missed Regulars (8+):** Supporters attending 8 or more home matches without a Season Card who would be missed by Season-Card-only consultation lists.
- **Home Supporter:** A member or ticket buyer purchasing tickets for home matches across the season (paid Core, Plus, and Pro members stay grouped as Home Supporters or Regular Match Buyers rather than one-off buyers).
- **Recurring Single Fixture:** Basic-tier accounts showing a single-fixture opponent buying pattern, flagged to monitor repeat-season single-team purchases as may be rival supporter.
- **International:** Overseas supporters who may only travel to attend a match once every couple of years.
- **Portaloos:** Suggested temporary toilet locations (such as `Carpark Gate 4`) for blocks with half-time queue pressure; blocks under a 1.0-minute wait show `None Required`.
- **Affiliated Fan Group Interest / Fan Group Opt-Ins:** Supporters who explicitly ticked opt-in to receive updates about affiliated supporter/fan groups (e.g. disabiled, LGBT+, women).

## Repository Hygiene

This repository includes a `.gitignore` to keep local environments, caches, and OS clutter out of version control, and an `MIT LICENSE` file for open reference and reuse of the synthetic prototype code.
