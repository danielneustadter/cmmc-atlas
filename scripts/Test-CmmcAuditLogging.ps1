<#
.SYNOPSIS
    Audits M365 audit-logging posture against CMMC / NIST 800-171 3.3.x.

.DESCRIPTION
    Read-only. Reports:
      - Whether the Purview unified audit log is enabled (3.3.1 - the big one)
      - Whether mailbox auditing is on by default (3.3.1 / 3.3.2)
      - A sample of recent unified audit records proving ingestion works

    Requires the Exchange Online Management module:
        Install-Module ExchangeOnlineManagement -Scope CurrentUser

.NOTES
    CMMC Atlas — unofficial assessment aid, not compliance advice.
    Controls: 3.3.1 (system auditing), 3.3.2 (user accountability)
#>
#Requires -Modules ExchangeOnlineManagement

[CmdletBinding()]
param()

Connect-ExchangeOnline -ShowBanner:$false

Write-Host "`n=== [3.3.1] Unified audit log ===" -ForegroundColor Cyan
$cfg = Get-AdminAuditLogConfig
if ($cfg.UnifiedAuditLogIngestionEnabled) {
    Write-Host "  Unified audit log ingestion: ENABLED" -ForegroundColor Green
} else {
    Write-Warning "Unified audit log ingestion is DISABLED. Enable it: Set-AdminAuditLogConfig -UnifiedAuditLogIngestionEnabled `$true"
}

Write-Host "`n=== [3.3.1] Mailbox auditing default ===" -ForegroundColor Cyan
$org = Get-OrganizationConfig
if ($org.AuditDisabled) {
    Write-Warning "Mailbox auditing is disabled org-wide (AuditDisabled = true)."
} else {
    Write-Host "  Mailbox auditing on by default: YES" -ForegroundColor Green
}

Write-Host "`n=== [3.3.1] Ingestion smoke test (last 24h sample) ===" -ForegroundColor Cyan
$results = Search-UnifiedAuditLog -StartDate (Get-Date).AddDays(-1) -EndDate (Get-Date) -ResultSize 10
if ($results) {
    $results | Select-Object CreationDate, UserIds, Operations | Format-Table -AutoSize
    Write-Host "  Records are flowing." -ForegroundColor Green
} else {
    Write-Warning "No audit records returned for the last 24h - verify ingestion and licensing."
}

Disconnect-ExchangeOnline -Confirm:$false
Write-Host "`nDone. Evidence above supports controls 3.3.1 and 3.3.2." -ForegroundColor Green
