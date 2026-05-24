$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outIco = Join-Path $PSScriptRoot 'icon.ico'

$size = 256
$bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode      = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode  = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode    = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.TextRenderingHint  = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

# Background: warm cream paper
$bg = [System.Drawing.ColorTranslator]::FromHtml('#f5f0e6')
$g.Clear($bg)

# Rounded rectangle background (so the icon looks app-like at small sizes)
$rectPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$pad = 8
$r = 44
$x = $pad; $y = $pad; $w = $size - 2*$pad; $h = $size - 2*$pad
$rectPath.AddArc($x,         $y,         $r*2, $r*2, 180, 90)
$rectPath.AddArc($x+$w-$r*2, $y,         $r*2, $r*2, 270, 90)
$rectPath.AddArc($x+$w-$r*2, $y+$h-$r*2, $r*2, $r*2,   0, 90)
$rectPath.AddArc($x,         $y+$h-$r*2, $r*2, $r*2,  90, 90)
$rectPath.CloseFigure()

# Fill the rounded body slightly darker than bg for depth
$bodyFill = [System.Drawing.ColorTranslator]::FromHtml('#ebe4d4')
$bodyBrush = New-Object System.Drawing.SolidBrush($bodyFill)
$g.FillPath($bodyBrush, $rectPath)

# Subtle warm brown stroke
$strokeColor = [System.Drawing.Color]::FromArgb(120, 139, 100, 55)
$strokePen = New-Object System.Drawing.Pen($strokeColor, 4)
$g.DrawPath($strokePen, $rectPath)

# Big 絮 character centered
$inkColor = [System.Drawing.ColorTranslator]::FromHtml('#2d2620')
$brush = New-Object System.Drawing.SolidBrush($inkColor)
# Pick a font that exists; SimSun is on every Chinese Windows
$fontName = 'SimSun'
try {
    $testFont = New-Object System.Drawing.Font('Microsoft YaHei', 10)
    $fontName = 'SimSun'
    $testFont.Dispose()
} catch {}
$font = New-Object System.Drawing.Font($fontName, 158, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment     = [System.Drawing.StringAlignment]::Center
$sf.LineAlignment = [System.Drawing.StringAlignment]::Center
$textRect = New-Object System.Drawing.RectangleF(0, 4, $size, $size)
$g.DrawString([char]0x7D6E, $font, $brush, $textRect, $sf)

# Encode bitmap as PNG (in-memory)
$pngStream = New-Object System.IO.MemoryStream
$bmp.Save($pngStream, [System.Drawing.Imaging.ImageFormat]::Png)
$pngBytes = $pngStream.ToArray()
$pngStream.Close()

# Write proper ICO container: one 256x256 PNG entry
$fs = New-Object System.IO.FileStream($outIco, [System.IO.FileMode]::Create)
$bw = New-Object System.IO.BinaryWriter($fs)

# ICONDIR (6 bytes)
$bw.Write([UInt16]0)        # reserved
$bw.Write([UInt16]1)        # type: 1 = icon
$bw.Write([UInt16]1)        # number of images

# ICONDIRENTRY (16 bytes)
$bw.Write([byte]0)          # width  (0 means 256)
$bw.Write([byte]0)          # height (0 means 256)
$bw.Write([byte]0)          # color palette count (0)
$bw.Write([byte]0)          # reserved
$bw.Write([UInt16]1)        # color planes
$bw.Write([UInt16]32)       # bits per pixel
$bw.Write([UInt32]$pngBytes.Length) # size of png data
$bw.Write([UInt32]22)       # offset of png data (6 header + 16 entry = 22)

# PNG payload
$bw.Write($pngBytes)
$bw.Close()
$fs.Close()

$g.Dispose(); $bmp.Dispose(); $font.Dispose(); $brush.Dispose(); $strokePen.Dispose(); $bodyBrush.Dispose()

if (Test-Path -LiteralPath $outIco) {
    $info = Get-Item -LiteralPath $outIco
    Write-Host ("OK icon.ico size=" + $info.Length + " bytes")
} else {
    Write-Host "FAIL"
    exit 1
}
