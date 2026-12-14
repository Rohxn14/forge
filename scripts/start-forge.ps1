# Starts Forge (API + frontend) if it isn't already running, then opens it in the browser.
# Run by the "Forge" scheduled task at Windows sign-in; safe to run by hand too.
$root = Split-Path -Parent $PSScriptRoot
$url = 'http://localhost:5173'

function Test-Port([int]$port) {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

if (-not (Test-Port 5173)) {
  # Minimized console so the servers are easy to find and stop (close the window).
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'title Forge && npm run dev:full' `
    -WorkingDirectory $root -WindowStyle Minimized

}

# Wait for both the frontend and the API so the app doesn't load before its data is available.
$deadline = (Get-Date).AddSeconds(120)
while (-not ((Test-Port 5173) -and (Test-Port 3001)) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }

Start-Process $url
