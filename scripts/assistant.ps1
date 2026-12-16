param([ValidateSet('enable','disable','start','pause','resume','stop','status','run')][string]$Action='status')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$mode=Join-Path (Get-Location) '.private\mode'
$startup=Join-Path ([Environment]::GetFolderPath('Startup')) 'Lumen Photo Assistant.lnk'
$exe=Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$params='-NoProfile -NonInteractive -WindowStyle Hidden -File "'+$PSCommandPath+'" run'
$mutexName='Local\LumenPhotoAssistant4'
function Set-LumenMode([string]$value) { [IO.File]::WriteAllText($mode,$value) }
if($Action -eq 'status'){
  $instance=$null
  $running=[Threading.Mutex]::TryOpenExisting($mutexName,[ref]$instance)
  if($instance){$instance.Dispose()}
  [pscustomobject]@{Running=$running;Startup=(Test-Path -LiteralPath $startup);Mode=$(if(Test-Path $mode){Get-Content $mode});Pending=(Test-Path '.private\pending-result.json')}
  return
}
if($Action -in 'enable','disable'){
  $link=(New-Object -ComObject WScript.Shell).CreateShortcut($startup)
  if((Test-Path -LiteralPath $startup) -and $link.Arguments -ne $params){throw 'A different Lumen installation owns the shortcut'}
  if($Action -eq 'disable'){
    if(Test-Path -LiteralPath $startup){Remove-Item -LiteralPath $startup}
    return
  }
  $link.TargetPath=$exe
  $link.Arguments=$params
  $link.WorkingDirectory=(Get-Location).Path
  $link.WindowStyle=7
  $link.Save()
}
if($Action -in 'pause','stop'){Set-LumenMode $Action;return}
if($Action -ne 'run'){
  Set-LumenMode 'run'
  Start-Process -WindowStyle Hidden -FilePath $exe -ArgumentList $params
  return
}
$mutex=New-Object Threading.Mutex($false,$mutexName)
try {
  try {$owned=$mutex.WaitOne(0)} catch [Threading.AbandonedMutexException] {$owned=$true}
  if(!$owned){return}
  if((Test-Path $mode) -and (Get-Content $mode) -eq 'stop'){Set-LumenMode 'run'}
  $cli=Get-Command codex.exe -ErrorAction SilentlyContinue
  if($cli){$env:LUMEN_CODEX=$cli.Source}
  & node.exe --use-env-proxy scripts/worker.mjs
} finally {
  if($owned){$mutex.ReleaseMutex()}
  $mutex.Dispose()
}
