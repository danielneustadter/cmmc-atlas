# 🧭 CMMC Atlas

**An interactive map of all 110 NIST SP 800-171 controls to their Microsoft 365 / Azure implementations — with a live DoD SPRS score calculator.**

CMMC Level 2 assessments are, in practice, an exercise in configuring the Microsoft stack: Entra ID, Intune, Purview, Defender, Sentinel, and (for ITAR scopes) GCC High. CMMC Atlas puts the whole picture on one screen: every control, what it says, which Microsoft service implements it, how many SPRS points it's worth, and where your assessment stands.

**No build, no backend, no telemetry.** One static page; your assessment lives in your browser's localStorage.

![Dashboard](docs/screenshots/dashboard.png)

## Features

- **All 110 controls** of NIST SP 800-171 Rev 2, organized by the 14 families, with full requirement text
- **Microsoft implementation mapping** for every control — which products, how to configure them, and licensing gotchas (E5/G5, Entra P2, GCC High)
- **Live SPRS score** per the official [DoD Assessment Methodology v1.2.1](https://www.acq.osd.mil/asda/dpc/cp/cyber/safeguarding.html): start at 110, deduct 1/3/5 points per unmet control, floor at −203
  - Partial-credit rules for **3.5.3 (MFA)** and **3.13.11 (FIPS crypto)** — 3 points instead of 5
  - **3.12.4 (SSP)** handled correctly: no point value, but without it a DoD assessment cannot be conducted (that's why the floor is −203, not −204)
- **PowerShell audit snippets** for key controls, using the Microsoft Graph SDK — copy straight from the control detail
- **Assessment tracking**: status + notes per control, family progress bars, filters by family / weight / status / product, full-text search
- **Export**: assessment as JSON (re-importable) or a POA&M-style CSV of unmet controls
- **Deep links**: `?control=3.5.3` opens a control, `?family=IA` pre-filters, `?demo=1` loads a sample mid-implementation assessment without touching your saved data

## Control detail

Each control shows the requirement, the Microsoft implementation approach, point value, and — where it makes sense — a read-only PowerShell audit you can run against your own tenant:

![Control detail](docs/screenshots/control-detail.png)

## Family drill-down

![Family filter](docs/screenshots/family-filter.png)

## Run it

```bash
git clone https://github.com/danielneustadter/cmmc-atlas.git
cd cmmc-atlas
python -m http.server 4336
```

Open <http://localhost:4336/?demo=1> for the demo assessment, or without `?demo=1` to start your own.

## Audit scripts

[`scripts/`](scripts/) contains standalone, **read-only** PowerShell audits that collect tenant evidence for specific controls:

| Script | Controls | What it checks |
|---|---|---|
| [`Test-CmmcMfa.ps1`](scripts/Test-CmmcMfa.ps1) | 3.5.2, 3.5.3, 3.1.12 | Conditional Access MFA policies, legacy-auth block, MFA registration coverage, phishing-resistant methods on privileged accounts |
| [`Test-CmmcPrivilegedAccess.ps1`](scripts/Test-CmmcPrivilegedAccess.ps1) | 3.1.5, 3.1.6, 3.1.7 | Directory role holders, Global Admin count, daily-driver accounts holding admin roles |
| [`Test-CmmcDeviceCompliance.ps1`](scripts/Test-CmmcDeviceCompliance.ps1) | 3.1.18, 3.1.19, 3.13.16, 3.4.1 | Intune compliance states, unencrypted devices, stale inventory |
| [`Test-CmmcAuditLogging.ps1`](scripts/Test-CmmcAuditLogging.ps1) | 3.3.1, 3.3.2 | Purview unified audit log, mailbox auditing, ingestion smoke test |

Requirements: [Microsoft Graph PowerShell SDK](https://learn.microsoft.com/powershell/microsoftgraph/installation) (`Install-Module Microsoft.Graph`) and, for the audit-logging script, `ExchangeOnlineManagement`. All scripts request read-only scopes.

> ⚠️ The scripts have been written against current Graph SDK cmdlets but **not run against a production tenant** — review before use, as you should with anything that touches your tenant.

## How SPRS scoring works (the 60-second version)

Under DFARS 252.204-7019/7020, contractors handling CUI self-assess against NIST SP 800-171 and post the score to SPRS. The methodology:

1. Start at **110** (one point per requirement).
2. For each requirement **not implemented**, deduct its assigned weight — **5** for controls whose absence enables exploitation (MFA, FIPS crypto, audit logging…), **3** for controls with specific-but-confined impact, **1** for the rest.
3. Two special cases: **3.5.3** and **3.13.11** deduct only 3 if partially implemented (MFA for remote/privileged only; encryption in place but not FIPS-validated).
4. **3.12.4** (the SSP) has no weight — but with no SSP, no assessment can happen at all.

Worst case: 110 − 313 = **−203**. A perfect score is **110**, and that's what a CMMC Level 2 certification effectively requires (POA&Ms are allowed only for a subset of 1-point controls, closed within 180 days).

## Disclaimer

CMMC Atlas is an unofficial study and self-assessment aid built to learn the Microsoft compliance stack. It is **not** affiliated with the DoD, NIST, the Cyber AB, or Microsoft, and it is not compliance or legal advice. Verify everything against [NIST SP 800-171 Rev 2](https://csrc.nist.gov/pubs/sp/800/171/r2/upd1/final) and the official [DoD Assessment Methodology](https://www.acq.osd.mil/asda/dpc/cp/cyber/safeguarding.html). Requirement text is reproduced from NIST SP 800-171 (public domain).

## License

[MIT](LICENSE)
