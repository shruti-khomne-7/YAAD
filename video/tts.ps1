# Voiceover: one WAV per narration segment, plus the user's spoken command and
# YAAD's short reply for the demo scenes. Offline Windows voices only.
#   narrator + YAAD reply : Microsoft Zira Desktop
#   the user               : Microsoft David Desktop
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File video\tts.ps1
param(
  [string]$NarratorVoice = "Microsoft Zira Desktop",
  [string]$UserVoice = "Microsoft David Desktop",
  [int]$Rate = -1
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $here "build\audio"
New-Item -ItemType Directory -Force -Path $out | Out-Null
$script = Get-Content -Raw -Encoding UTF8 (Join-Path $here "script.json") | ConvertFrom-Json

function Save-Speech([string]$text, [string]$voice, [string]$path, [int]$rate) {
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $synth.SelectVoice($voice)
  $synth.Rate = $rate
  $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
  $synth.SetOutputToWaveFile($path, $fmt)
  $synth.Speak($text)
  $synth.Dispose()
  Write-Output $path
}

foreach ($seg in $script.segments) {
  Save-Speech ([string]$seg.say) $NarratorVoice (Join-Path $out ($seg.id + ".wav")) $Rate
  if ($seg.user)  { Save-Speech ([string]$seg.user)  $UserVoice     (Join-Path $out ($seg.id + "_user.wav"))  0 }
  if ($seg.reply) { Save-Speech ([string]$seg.reply) $NarratorVoice (Join-Path $out ($seg.id + "_reply.wav")) $Rate }
}
