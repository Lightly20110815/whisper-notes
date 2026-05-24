$ErrorActionPreference = 'Stop'

# Build filename from Unicode code points to avoid source-file encoding pitfalls
# 絮 = U+7D6E, 语 = U+8BED, 碎 = U+788E, 念 = U+5FF5
$name = [char]0x7D6E + [char]0x8BED + '.lnk'

$desktop  = [Environment]::GetFolderPath('Desktop')
$linkPath = Join-Path $desktop $name
$projDir  = $PSScriptRoot
$exe      = Join-Path $projDir 'node_modules\electron\dist\electron.exe'
$desc     = [char]0x788E + [char]0x788E + [char]0x5FF5 + ' whisper'

if (-not (Test-Path -LiteralPath $exe)) {
    Write-Host "Electron binary not found. Run 'pnpm install' first."
    exit 1
}

if (Test-Path -LiteralPath $linkPath) {
    Remove-Item -LiteralPath $linkPath -Force
}

$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($linkPath)
$sc.TargetPath       = $exe
$sc.Arguments        = '.'
$sc.WorkingDirectory = $projDir
$sc.Description      = $desc
$sc.IconLocation     = $exe + ',0'
$sc.Save()

Write-Host ("OK -> " + $linkPath)
