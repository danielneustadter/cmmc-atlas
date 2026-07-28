<#
.SYNOPSIS
    Audits Intune device posture against CMMC / NIST 800-171 device controls.

.DESCRIPTION
    Read-only. Reports:
      - Managed device count by compliance state (3.1.18 - mobile device connection)
      - Devices without storage encryption (3.1.19 / 3.13.16 - encrypt CUI)
      - Stale devices not checked in for 30+ days (hygiene / 3.4.1 inventory)

    Requires the Microsoft Graph PowerShell SDK.

.NOTES
    CMMC Atlas — unofficial assessment aid, not compliance advice.
    Controls: 3.1.18, 3.1.19, 3.13.16, 3.4.1
#>
#Requires -Modules Microsoft.Graph.Authentication

[CmdletBinding()]
param([int]$StaleDays = 30)

Connect-MgGraph -Scopes "DeviceManagementManagedDevices.Read.All" -NoWelcome

$devices = Get-MgDeviceManagementManagedDevice -All

Write-Host "`n=== [3.1.18] Managed devices by compliance state ===" -ForegroundColor Cyan
$devices | Group-Object ComplianceState | Sort-Object Count -Descending |
    Select-Object Name, Count | Format-Table -AutoSize
$nonCompliant = $devices | Where-Object ComplianceState -ne "compliant"
if ($nonCompliant) {
    Write-Warning "$($nonCompliant.Count) device(s) not compliant. Confirm Conditional Access blocks them from CUI."
}

Write-Host "=== [3.1.19 / 3.13.16] Devices without storage encryption ===" -ForegroundColor Cyan
$unencrypted = $devices | Where-Object { -not $_.IsEncrypted }
if ($unencrypted) {
    $unencrypted | Select-Object DeviceName, OperatingSystem, UserPrincipalName |
        Format-Table -AutoSize
    Write-Warning "$($unencrypted.Count) device(s) report no encryption - direct 3.13.16 finding."
} else {
    Write-Host "  All managed devices report storage encryption." -ForegroundColor Green
}

Write-Host "`n=== [3.4.1] Stale devices (no check-in for $StaleDays+ days) ===" -ForegroundColor Cyan
$cutoff = (Get-Date).AddDays(-$StaleDays)
$stale = $devices | Where-Object { $_.LastSyncDateTime -lt $cutoff }
if ($stale) {
    $stale | Sort-Object LastSyncDateTime |
        Select-Object DeviceName, UserPrincipalName, LastSyncDateTime | Format-Table -AutoSize
    Write-Host "  Retire or investigate - stale devices corrupt your baseline inventory." -ForegroundColor Yellow
} else {
    Write-Host "  No stale devices." -ForegroundColor Green
}

Disconnect-MgGraph | Out-Null
Write-Host "`nDone. Evidence above supports controls 3.1.18, 3.1.19, 3.13.16, 3.4.1." -ForegroundColor Green
