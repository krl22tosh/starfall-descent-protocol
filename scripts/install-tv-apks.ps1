# STARFALL TV — install the Android TV APK on Karl's Shield + HY300 Pro projector.
#
# 1. Download the APK from GitHub: repo krl22tosh/starfall-descent-protocol
#    -> Actions -> "Android APKs" -> latest run -> Artifacts
#    -> STARFALL-AndroidTV-<version>-debug (unzip it into Downloads).
# 2. Run:  powershell -ExecutionPolicy Bypass -File .\install-tv-apks.ps1
#    Options: -Only Shield | -Only Projector | -ApkPath C:\path\to.apk
#
# Devices (ADB over Wi-Fi must be enabled on both; accept the
# "Allow debugging?" prompt on each device the first time):
#   NVIDIA Shield      192.168.1.180:5555
#   HY300 Pro projector 192.168.1.138:5555
# In the app, enter the game server address: http://192.168.1.182:8090
#
# Safe by default: installs with -r (keeps app data/server address). If the
# new APK was signed with a different key than the installed build, Android
# refuses the update; the script then explains and only uninstalls first if
# you explicitly type UNINSTALL for that device. Nothing is wiped silently.

param(
    [string]$ApkPath = "",
    [ValidateSet("Both", "Shield", "Projector")]
    [string]$Only = "Both"
)

$ErrorActionPreference = "Continue"
$Package = "com.starfalldescent.tv"
$ServerAddress = "http://192.168.1.182:8090"
$Devices = @(
    @{ Name = "NVIDIA Shield";       Serial = "192.168.1.180:5555" },
    @{ Name = "HY300 Pro projector"; Serial = "192.168.1.138:5555" }
)
if ($Only -eq "Shield")    { $Devices = @($Devices[0]) }
if ($Only -eq "Projector") { $Devices = @($Devices[1]) }

# --- find adb ---
$adb = $null
foreach ($candidate in @(
    (Join-Path $env:USERPROFILE "Downloads\platform-tools\adb.exe"),
    (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe")
)) { if (Test-Path $candidate) { $adb = $candidate; break } }
if (-not $adb) {
    $onPath = Get-Command adb -ErrorAction SilentlyContinue
    if ($onPath) { $adb = $onPath.Source }
}
if (-not $adb) {
    Write-Host "adb.exe not found. Put platform-tools in Downloads (Downloads\platform-tools\adb.exe) or install Android SDK platform-tools."
    Read-Host "Press Enter to close"; exit 1
}
Write-Host "Using adb: $adb"

# --- find APK ---
if (-not $ApkPath) {
    $downloads = Join-Path $env:USERPROFILE "Downloads"
    $found = Get-ChildItem -Path $downloads -Filter "STARFALL-AndroidTV*.apk" -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($found) { $ApkPath = $found.FullName }
}
if (-not $ApkPath -or -not (Test-Path $ApkPath)) {
    Write-Host "APK not found. Download STARFALL-AndroidTV-<version>-debug from GitHub Actions artifacts, unzip into Downloads, then re-run (or pass -ApkPath)."
    Read-Host "Press Enter to close"; exit 1
}
Write-Host "APK: $ApkPath"
Write-Host "Size: $((Get-Item $ApkPath).Length) bytes  SHA256: $((Get-FileHash $ApkPath -Algorithm SHA256).Hash)"

foreach ($device in $Devices) {
    $serial = $device.Serial
    Write-Host ""
    Write-Host "=== $($device.Name) ($serial) ==="
    & $adb connect $serial
    Start-Sleep -Seconds 2
    $state = (& $adb -s $serial get-state 2>$null | Out-String).Trim()
    if ($state -ne "device") {
        Write-Host "Not reachable (state: '$state'). Check it's on, on Wi-Fi, ADB debugging enabled, and accept the 'Allow debugging?' prompt on the device. Skipping."
        continue
    }
    $model = (& $adb -s $serial shell getprop ro.product.model 2>$null | Out-String).Trim()
    Write-Host "Connected: $model"

    $output = (& $adb -s $serial install -r $ApkPath 2>&1 | Out-String)
    Write-Host $output.Trim()

    if ($output -match "INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match|INSTALL_PARSE_FAILED_INCONSISTENT_CERTIFICATES") {
        Write-Host "Signature mismatch: the installed STARFALL TV was signed with a different key"
        Write-Host "(e.g. the earlier Muse build vs a GitHub Actions build), so Android won't update it in place."
        Write-Host "Uninstalling first loses the saved server address (you'd re-enter $ServerAddress) but nothing else."
        $answer = Read-Host "Type UNINSTALL to uninstall then install on $($device.Name), anything else to skip this device"
        if ($answer -eq "UNINSTALL") {
            & $adb -s $serial uninstall $Package
            $output = (& $adb -s $serial install $ApkPath 2>&1 | Out-String)
            Write-Host $output.Trim()
        } else {
            Write-Host "Skipped $($device.Name); existing install untouched."
            continue
        }
    }

    if ($output -match "Success") {
        Write-Host "Installed. Launching STARFALL TV..."
        & $adb -s $serial shell am start -n "$Package/.MainActivity"
        Write-Host ">>> If it asks for the server, enter: $ServerAddress"
    } else {
        Write-Host "Install did not report Success on $($device.Name) — see output above."
    }
}

Write-Host ""
Write-Host "Done. Server address to enter in-app if prompted: $ServerAddress"
Read-Host "Press Enter to close"
