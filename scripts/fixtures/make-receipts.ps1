# Generates synthetic receipt PNGs from receipts.json (System.Drawing, Windows PowerShell 5.1+).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/fixtures/make-receipts.ps1
Add-Type -AssemblyName System.Drawing
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$spec = Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'receipts.json') | ConvertFrom-Json
$font = New-Object System.Drawing.Font('Consolas', 15, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$bold = New-Object System.Drawing.Font('Consolas', 17, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
foreach ($r in $spec.receipts) {
  $lineH = 22; $pad = 24
  $w = 400; $h = $pad * 2 + $lineH * $r.lines.Count
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::FromArgb(250, 248, 242))
  $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(30, 30, 30))
  $y = $pad
  for ($i = 0; $i -lt $r.lines.Count; $i++) {
    $f = if ($i -eq 0) { $bold } else { $font }
    $g.DrawString([string]$r.lines[$i], $f, $brush, 18, $y)
    $y += $lineH
  }
  $out = Join-Path $dir $r.file
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  Write-Output "wrote $out ($w x $h)"
}
