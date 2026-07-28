<#
.SYNOPSIS
    Audits privileged access against CMMC / NIST 800-171 3.1.5 (least privilege).

.DESCRIPTION
    Read-only. Reports:
      - Members of every activated directory role (who holds what)
      - Global Administrator count (target: 2-5, all PIM-eligible, none standing)
      - Accounts that look like daily-driver users holding admin roles (mailbox-enabled UPNs)

    Requires the Microsoft Graph PowerShell SDK.

.NOTES
    CMMC Atlas — unofficial assessment aid, not compliance advice.
    Controls: 3.1.5 (least privilege), 3.1.6 (non-privileged accounts), 3.1.7 (privileged functions)
#>
#Requires -Modules Microsoft.Graph.Authentication

[CmdletBinding()]
param()

Connect-MgGraph -Scopes "RoleManagement.Read.Directory", "Directory.Read.All" -NoWelcome

Write-Host "`n=== [3.1.5] Directory role holders ===" -ForegroundColor Cyan
$roles = Get-MgDirectoryRole -All
$report = foreach ($role in $roles) {
    $members = Get-MgDirectoryRoleMember -DirectoryRoleId $role.Id -All
    foreach ($m in $members) {
        [pscustomobject]@{
            Role   = $role.DisplayName
            Member = $m.AdditionalProperties.userPrincipalName ?? $m.AdditionalProperties.displayName
            Type   = ($m.AdditionalProperties."@odata.type" -replace "#microsoft.graph.", "")
        }
    }
}
$report | Sort-Object Role, Member | Format-Table -AutoSize

Write-Host "=== [3.1.5] Global Administrator count ===" -ForegroundColor Cyan
$gaCount = ($report | Where-Object Role -eq "Global Administrator").Count
Write-Host "  Global Admins: $gaCount"
if ($gaCount -gt 5) {
    Write-Warning "More than 5 Global Admins. Microsoft and CMMC assessors both expect 2-5, PIM-eligible."
} elseif ($gaCount -lt 2) {
    Write-Warning "Fewer than 2 Global Admins - lockout risk with no break-glass."
} else {
    Write-Host "  Within the recommended 2-5 range." -ForegroundColor Green
}

Write-Host "`n=== [3.1.6] Admin accounts that look like daily-driver accounts ===" -ForegroundColor Cyan
# Heuristic: privileged UPNs should be dedicated (e.g., adm-*, *-admin) cloud-only accounts.
$suspect = $report | Where-Object { $_.Type -eq "user" -and $_.Member -notmatch "^(adm[-._]|admin[-._])|[-._]admin@" } |
    Select-Object -Unique Member, Role
if ($suspect) {
    $suspect | Format-Table -AutoSize
    Write-Host "  Review: these role holders don't follow a dedicated-admin naming pattern." -ForegroundColor Yellow
} else {
    Write-Host "  All role holders follow a dedicated-admin naming pattern." -ForegroundColor Green
}

Disconnect-MgGraph | Out-Null
Write-Host "`nDone. Evidence above supports controls 3.1.5, 3.1.6, 3.1.7." -ForegroundColor Green
