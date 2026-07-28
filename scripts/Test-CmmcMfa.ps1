<#
.SYNOPSIS
    Audits MFA posture in an Entra ID tenant against CMMC / NIST 800-171 3.5.3.

.DESCRIPTION
    Read-only. Reports:
      - Conditional Access policies that require MFA (and their state)
      - Whether legacy authentication is blocked (3.5.2 / 3.5.10 supporting evidence)
      - MFA registration coverage across all users
      - Privileged users without phishing-resistant methods registered

    Requires the Microsoft Graph PowerShell SDK:
        Install-Module Microsoft.Graph -Scope CurrentUser

.NOTES
    CMMC Atlas — unofficial assessment aid, not compliance advice.
    Controls: 3.5.3 (MFA), 3.5.2 (authentication), 3.1.12 (remote access)
#>
#Requires -Modules Microsoft.Graph.Authentication

[CmdletBinding()]
param()

Connect-MgGraph -Scopes "Policy.Read.All", "AuditLog.Read.All", "RoleManagement.Read.Directory" -NoWelcome

Write-Host "`n=== [3.5.3] Conditional Access policies requiring MFA ===" -ForegroundColor Cyan
$policies = Get-MgIdentityConditionalAccessPolicy
$mfaPolicies = $policies | Where-Object {
    $_.GrantControls.BuiltInControls -contains "mfa" -or
    $_.GrantControls.AuthenticationStrength.Id
}
if (-not $mfaPolicies) {
    Write-Warning "No Conditional Access policy requires MFA. Expect a 5-point SPRS deduction for 3.5.3."
}
$mfaPolicies | Select-Object DisplayName, State,
    @{n = "AppliesTo"; e = { $_.Conditions.Users.IncludeUsers -join "," }} | Format-Table -AutoSize

Write-Host "=== [3.5.2] Legacy authentication blocked? ===" -ForegroundColor Cyan
$legacyBlock = $policies | Where-Object {
    $_.Conditions.ClientAppTypes -contains "exchangeActiveSync" -or
    $_.Conditions.ClientAppTypes -contains "other"
} | Where-Object { $_.GrantControls.BuiltInControls -contains "block" }
if ($legacyBlock) {
    $legacyBlock | Select-Object DisplayName, State | Format-Table -AutoSize
} else {
    Write-Warning "No policy blocks legacy authentication clients."
}

Write-Host "=== [3.5.3] MFA registration coverage ===" -ForegroundColor Cyan
$reg = Get-MgReportAuthenticationMethodUserRegistrationDetail -All
$reg | Group-Object IsMfaRegistered | ForEach-Object {
    $label = if ($_.Name -eq "True") { "MFA registered" } else { "NOT registered" }
    Write-Host ("  {0,-16} {1,5}" -f $label, $_.Count)
}
$pct = [math]::Round(100 * ($reg | Where-Object IsMfaRegistered).Count / [math]::Max($reg.Count, 1), 1)
Write-Host "  Coverage: $pct%"
if ($pct -lt 100) {
    Write-Host "  Partial credit note: MFA for remote+privileged only = 3-point deduction instead of 5." -ForegroundColor Yellow
}

Write-Host "`n=== [3.5.3] Privileged users: phishing-resistant methods ===" -ForegroundColor Cyan
$privIds = Get-MgRoleManagementDirectoryRoleAssignment -All | Select-Object -ExpandProperty PrincipalId -Unique
$phishResistant = "fido2SecurityKey", "windowsHelloForBusiness", "passKeyDeviceBound"
$reg | Where-Object { $_.Id -in $privIds } | ForEach-Object {
    $methods = @($_.MethodsRegistered)
    $strong = $methods | Where-Object { $_ -in $phishResistant }
    [pscustomobject]@{
        User             = $_.UserPrincipalName
        PhishResistant   = [bool]$strong
        Methods          = $methods -join ", "
    }
} | Sort-Object PhishResistant | Format-Table -AutoSize

Disconnect-MgGraph | Out-Null
Write-Host "Done. Evidence above supports controls 3.5.2, 3.5.3, 3.1.12." -ForegroundColor Green
