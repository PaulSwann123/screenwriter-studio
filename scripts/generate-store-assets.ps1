param(
  [string]$SourceIcon = "build\icon-master.png",
  [string]$OutputDirectory = "msix-assets"
)

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $root $SourceIcon
$outputPath = Join-Path $root $OutputDirectory
New-Item -ItemType Directory -Force -Path $outputPath | Out-Null

$source = [System.Drawing.Image]::FromFile($sourcePath)

function Save-Square([int]$Size, [string]$Name) {
  $bitmap = New-Object System.Drawing.Bitmap($Size, $Size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.Clear([System.Drawing.Color]::Transparent)
  $graphics.DrawImage($source, 0, 0, $Size, $Size)
  $bitmap.Save((Join-Path $outputPath $Name), [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bitmap.Dispose()
}

Save-Square 44 "Square44x44Logo.png"
Save-Square 50 "StoreLogo.png"
Save-Square 71 "Square71x71Logo.png"
Save-Square 150 "Square150x150Logo.png"
Save-Square 310 "Square310x310Logo.png"

$bitmap = New-Object System.Drawing.Bitmap(310, 150)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$graphics.Clear([System.Drawing.Color]::FromArgb(38, 255, 200))
$graphics.DrawImage($source, 91, 11, 128, 128)
$bitmap.Save((Join-Path $outputPath "Wide310x150Logo.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$bitmap.Dispose()
$source.Dispose()
