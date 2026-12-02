#Requires -Version 5.1
<#
    build.ps1 - Build the Duzhi Android APK without Gradle.

    Pipeline:  aapt2 compile -> aapt2 link -> javac -> d8 -> zip in dex
               -> zipalign -> apksigner

    Requires (env var or parameter):
      JAVA_HOME        JDK 17
      ANDROID_SDK_ROOT Android SDK with platform android-34 + build-tools 34.x

    Usage:
      powershell -ExecutionPolicy Bypass -File tools\build.ps1 -Keystore ..\secret\duzhi.keystore

    NOTE: aapt2 is a native binary and cannot handle non-ASCII paths.
          Keep this repo and the SDK under pure ASCII paths (e.g. E:\tally_book).
#>
[CmdletBinding()]
param(
    [string]$SdkDir     = $env:ANDROID_SDK_ROOT,
    [string]$OutApk     = "",
    [string]$Keystore   = $env:DUZHI_KEYSTORE,
    [string]$KsAlias    = "duzhi",
    [string]$KsPass     = $env:DUZHI_KS_PASS,
    [string]$KeyPass    = "",
    [string]$VersionName = "",
    [int]   $VersionCode = 0
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$AppDir   = Join-Path $RepoRoot "android\app\src\main"
$BuildDir = Join-Path $RepoRoot "build"
$DistDir  = Join-Path $RepoRoot "dist"

function Fail([string]$msg) {
    Write-Host ""
    Write-Host "ERROR: $msg" -ForegroundColor Red
    exit 1
}

function Step([string]$msg) {
    Write-Host ""
    Write-Host "==> $msg" -ForegroundColor Cyan
}

# --- sanity checks -----------------------------------------------------------

if ($RepoRoot -match '[^\x00-\x7F]') {
    Fail "Repo path contains non-ASCII characters ('$RepoRoot'). aapt2 will fail. Move it to an ASCII path."
}
if (-not $SdkDir)      { Fail "Android SDK not found. Set ANDROID_SDK_ROOT or pass -SdkDir." }
if ($SdkDir -match '[^\x00-\x7F]') {
    Fail "SDK path contains non-ASCII characters ('$SdkDir'). aapt2 will fail."
}
if (-not $env:JAVA_HOME) { Fail "JAVA_HOME is not set. Point it at a JDK 17 install." }

$javaHome = $env:JAVA_HOME
$javac    = Join-Path $javaHome "bin\javac.exe"
$keytool  = Join-Path $javaHome "bin\keytool.exe"
foreach ($f in @($javac, $keytool)) {
    if (-not (Test-Path $f)) { Fail "Missing: $f" }
}

$buildTools = Get-ChildItem (Join-Path $SdkDir "build-tools") -Directory -ErrorAction SilentlyContinue |
              Sort-Object { [int]($_.Name -split '\.')[0] } -Descending | Select-Object -First 1
if (-not $buildTools) { Fail "No build-tools found under $SdkDir\build-tools." }

$platforms = Get-ChildItem (Join-Path $SdkDir "platforms") -Directory -ErrorAction SilentlyContinue |
             Sort-Object { [int](($_.Name -split '-')[-1]) } -Descending | Select-Object -First 1
if (-not $platforms) { Fail "No platform found under $SdkDir\platforms." }

$androidJar = Join-Path $platforms.FullName "android.jar"
$bt         = $buildTools.FullName
$minSdk     = 24
$targetSdk  = [int](($platforms.Name -split '-')[-1])

if (-not $OutApk) { $OutApk = Join-Path $DistDir "duzhi.apk" }
if (-not (Test-Path $OutApk)) { New-Item -ItemType Directory -Force -Path (Split-Path $OutApk) | Out-Null }

Write-Host "repo     : $RepoRoot"
Write-Host "sdk      : $SdkDir"
Write-Host "platform : $($platforms.Name)"
Write-Host "tools    : $($buildTools.Name)"
Write-Host "output   : $OutApk"

# --- 1. sync web assets ------------------------------------------------------

Step "Syncing web assets into android assets"
$assetsWeb = Join-Path $AppDir "assets\web"
if (Test-Path $assetsWeb) { Remove-Item -Recurse -Force $assetsWeb }
New-Item -ItemType Directory -Force -Path $assetsWeb | Out-Null

$webItems = @("index.html", "manifest.webmanifest", "sw.js", "assets", "icons")
foreach ($item in $webItems) {
    $src = Join-Path $RepoRoot $item
    if (-not (Test-Path $src)) { Fail "Missing web file: $item (repo root looks incomplete)" }
    Copy-Item -Recurse -Force $src -Destination $assetsWeb
}
Write-Host "copied: $($webItems -join ', ')"

# --- 2. clean build dir ------------------------------------------------------

if (Test-Path $BuildDir) { Remove-Item -Recurse -Force $BuildDir }
foreach ($d in @("classes", "dex", "res")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $BuildDir $d) | Out-Null
}

# --- 3. javac ----------------------------------------------------------------

Step "Compiling Java"
$sources = Get-ChildItem -Recurse -Filter *.java (Join-Path $AppDir "java") | ForEach-Object { $_.FullName }
if (-not $sources) { Fail "No .java sources found." }
& $javac -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath $androidJar `
        -d (Join-Path $BuildDir "classes") $sources
if ($LASTEXITCODE -ne 0) { Fail "javac failed." }

# --- 4. d8 -------------------------------------------------------------------

Step "Dexing (d8)"
$classFiles = Get-ChildItem -Recurse -Filter *.class (Join-Path $BuildDir "classes") | ForEach-Object { $_.FullName }
& (Join-Path $bt "d8.bat") --lib $androidJar --min-api $minSdk --output (Join-Path $BuildDir "dex") $classFiles
if ($LASTEXITCODE -ne 0) { Fail "d8 failed." }

# --- 5. aapt2 compile + link -------------------------------------------------

Step "Compiling resources (aapt2)"
& (Join-Path $bt "aapt2.exe") compile --dir (Join-Path $AppDir "res") -o (Join-Path $BuildDir "res\res.zip")
if ($LASTEXITCODE -ne 0) { Fail "aapt2 compile failed." }

Step "Linking APK (aapt2)"
$linkArgs = @(
    "link",
    "-o", (Join-Path $BuildDir "base.apk"),
    "-I", $androidJar,
    "--manifest", (Join-Path $AppDir "AndroidManifest.xml"),
    "-R", (Join-Path $BuildDir "res\res.zip"),
    "-A", (Join-Path $AppDir "assets"),
    "--auto-add-overlay",
    "--min-sdk-version", "$minSdk",
    "--target-sdk-version", "$targetSdk"
)
if ($VersionCode -gt 0)  { $linkArgs += @("--version-code", "$VersionCode") }
if ($VersionName)        { $linkArgs += @("--version-name", $VersionName) }
& (Join-Path $bt "aapt2.exe") @linkArgs
if ($LASTEXITCODE -ne 0) { Fail "aapt2 link failed." }

# --- 6. add classes.dex into the apk ----------------------------------------

Step "Packing classes.dex"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dexPath   = Join-Path $BuildDir "dex\classes.dex"
$baseApk   = Join-Path $BuildDir "base.apk"
$dexedApk  = Join-Path $BuildDir "app-dexed.apk"
Copy-Item $baseApk $dexedApk -Force
$zip = [System.IO.Compression.ZipFile]::Open($dexedApk, [System.IO.Compression.ZipArchiveMode]::Update)
try {
    $entry = $zip.GetEntry("classes.dex")
    if ($entry) { $entry.Delete() }
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, $dexPath, "classes.dex",
        [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
} finally {
    $zip.Dispose()
}

# --- 7. zipalign -------------------------------------------------------------

Step "Aligning (zipalign)"
$alignedApk = Join-Path $BuildDir "app-aligned.apk"
& (Join-Path $bt "zipalign.exe") -f -p 4 $dexedApk $alignedApk
if ($LASTEXITCODE -ne 0) { Fail "zipalign failed." }

# --- 8. sign -----------------------------------------------------------------

Step "Signing"
if (-not $Keystore)  { Fail "No keystore. Pass -Keystore <path> or set DUZHI_KEYSTORE." }
if (-not (Test-Path $Keystore)) { Fail "Keystore not found: $Keystore" }
if (-not $KsPass)    { Fail "No keystore password. Pass -KsPass or set DUZHI_KS_PASS." }
if (-not $KeyPass)   { $KeyPass = $KsPass }

Remove-Item $OutApk -Force -ErrorAction SilentlyContinue
& (Join-Path $bt "apksigner.bat") sign `
    --ks $Keystore --ks-key-alias $KsAlias `
    --ks-pass "pass:$KsPass" --key-pass "pass:$KeyPass" `
    --out $OutApk $alignedApk
if ($LASTEXITCODE -ne 0) { Fail "apksigner failed." }

Step "Verifying"
$verifyOut = & (Join-Path $bt "apksigner.bat") verify --print-certs $OutApk
$verifyRc  = $LASTEXITCODE
if ($verifyRc -ne 0) {
    $verifyOut | ForEach-Object { Write-Host $_ }
    Fail "Signature verification failed."
}
$verifyOut | Where-Object { $_ -match "Verifies|scheme|SHA-256" } | Select-Object -First 4 | ForEach-Object {
    Write-Host "  $_"
}

$size = (Get-Item $OutApk).Length
Write-Host ""
Write-Host "Done: $OutApk ($([math]::Round($size/1KB,1)) KB)" -ForegroundColor Green
