param([string]$ToolsDir = 'D:/codex/highjob/.growth-v2-auth-tools')
$ErrorActionPreference='Stop'
$goVersion='go1.27.4'
$goSha='178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e'
$authVersion='v2.199.0'
$authCommit='0725a1d90cd9fbbb2a26f3baf18afd400a436f66'
New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
$toolsAbsolute=(Resolve-Path -LiteralPath $ToolsDir).Path
$archive=Join-Path $toolsAbsolute "$goVersion.windows-amd64.zip"
if (!(Test-Path -LiteralPath $archive) -or (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $goSha) {
  # Keep server certificate verification. Offline Windows revocation checks are best-effort;
  # the complete archive must additionally match the pinned official SHA-256 below.
  & curl.exe --ssl-revoke-best-effort -L --fail --silent --show-error --connect-timeout 20 --max-time 180 --output $archive "https://dl.google.com/go/$goVersion.windows-amd64.zip"
  if ($LASTEXITCODE -ne 0) { throw 'Official Go download failed' }
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $goSha) { throw 'Go checksum mismatch' }
$goExe=Join-Path $toolsAbsolute 'go/bin/go.exe'
if (!(Test-Path -LiteralPath $goExe)) { & tar.exe -xf $archive -C $toolsAbsolute; if ($LASTEXITCODE -ne 0) { throw 'Go extraction failed' } }
$sourceDir=Join-Path $toolsAbsolute 'auth-src'
if (!(Test-Path -LiteralPath $sourceDir)) { & git clone --depth 1 --branch $authVersion https://github.com/supabase/auth.git $sourceDir; if ($LASTEXITCODE -ne 0) { throw 'Official Auth source clone failed' } }
if ((& git -C $sourceDir rev-parse HEAD).Trim() -ne $authCommit) { throw 'Auth source does not match the pinned official commit' }
if (& git -C $sourceDir status --porcelain --untracked-files=no) { throw 'Auth tracked source is modified; use a clean checkout' }
$original=Join-Path $sourceDir 'cmd/serve_cmd.go'
$source=Get-Content -LiteralPath $original -Raw
$pattern='(?s)\tlc := net\.ListenConfig\{.*?\n\t\}\n\tlistener'
if ([regex]::Matches($source,$pattern).Count -ne 1) { throw 'The reviewed listener-only Windows overlay no longer matches' }
$portable=$source.Replace([char]9+'"syscall"','').Replace([char]9+'"golang.org/x/sys/unix"','')
$portable=[regex]::Replace($portable,$pattern,([char]9+'lc := net.ListenConfig{}'+[char]10+[char]9+'listener'))
$overlayDir=Join-Path $toolsAbsolute 'windows-overlay'
New-Item -ItemType Directory -Force -Path $overlayDir | Out-Null
$overlayFile=Join-Path $overlayDir 'serve_cmd.go'
[System.IO.File]::WriteAllText($overlayFile,$portable,[System.Text.UTF8Encoding]::new($false))
$overlayJson=Join-Path $toolsAbsolute 'windows-overlay.json'
$replace=@{};$replace[$original]=$overlayFile
@{Replace=$replace} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $overlayJson -Encoding UTF8
$env:GOPATH=Join-Path $toolsAbsolute 'gopath'
$env:GOCACHE=Join-Path $toolsAbsolute 'go-cache'
$env:CGO_ENABLED='0';$env:GOTOOLCHAIN='local'
& $goExe -C $sourceDir mod verify
if ($LASTEXITCODE -ne 0) { throw 'Go module verification failed' }
$binary=Join-Path $toolsAbsolute 'gotrue-v2.199.0-windows.exe'
& $goExe -C $sourceDir build -overlay $overlayJson -buildvcs=false -trimpath -tags purego -ldflags '-buildid= -s -w -X github.com/supabase/auth/internal/utilities.Version=v2.199.0' -o $binary .
if ($LASTEXITCODE -ne 0) { throw 'Windows Auth build failed' }
$binarySha=(Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash.ToLowerInvariant()
if ($binarySha -ne '6f22b3a5eb40d0337fc9ab645b6ef0bc921ccbeb4d4434fa0973640f68a45f81') { throw 'Auth build differs from the two-path reproducible reference; do not relax the checksum' }
$manifest=@{authVersion=$authVersion;authCommit=$authCommit;goVersion=$goVersion;goArchiveSha256=$goSha;binarySha256=$binarySha;buildTags='purego';linkFlags='-buildid= -s -w -X github.com/supabase/auth/internal/utilities.Version=v2.199.0';overlaySha256=(Get-FileHash -LiteralPath $overlayFile -Algorithm SHA256).Hash.ToLowerInvariant();overlayScope='HTTP listener only: remove Unix SO_REUSEPORT; authentication, mail, signatures and migrations unchanged'}
$manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $toolsAbsolute 'auth-manifest.json') -Encoding UTF8
$manifest | ConvertTo-Json
