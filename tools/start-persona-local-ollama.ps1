#Requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Root,[switch]$Restart)
$ErrorActionPreference='Stop'
$rootPath=(Resolve-Path -LiteralPath $Root).Path
if((Get-Item -LiteralPath $rootPath).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Model root must be a real directory'}
$metaFile=Join-Path $rootPath 'ollama-service.json'
$exe=Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
if(-not(Test-Path -LiteralPath $exe)){throw 'Existing Ollama executable not found; no installation attempted'}
$existing=$null
try{$existing=Invoke-RestMethod -Uri 'http://127.0.0.1:11435/api/version' -NoProxy -TimeoutSec 3}catch{}
if($existing){
 $meta=Get-Content -Raw -LiteralPath $metaFile | ConvertFrom-Json
 if([IO.Path]::GetFullPath($meta.models) -ne (Join-Path $rootPath 'models')){throw 'Different model store in ownership receipt; service retained unchanged'}
 $owner=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$meta.pid)
 $listener=Get-NetTCPConnection -LocalPort 11435 -State Listen
 if($owner.ExecutablePath -ne $exe -or $owner.CommandLine -notmatch '\sserve$' -or $listener.OwningProcess -notcontains $owner.ProcessId){throw 'Unknown service owns port 11435; retained unchanged'}
 if(-not $Restart){
  if($meta.context -ne 65536 -or $meta.contextCheckpoints -ne 4 -or $meta.cacheRamMiB -ne 512){throw 'Different existing settings; inspect before explicit restart'}
  Write-Output ('Reused isolated Ollama PID '+$meta.pid);return
 }
 $running=Invoke-RestMethod -Uri 'http://127.0.0.1:11435/api/ps' -NoProxy -TimeoutSec 5
 # /api/ps is empty during a cold load. A live native runner is still work.
 $runners=@(Get-CimInstance Win32_Process -Filter ('ParentProcessId='+[int]$meta.pid) | Where-Object { $_.Name -eq 'llama-server.exe' })
 if(@($running.models).Count -or $runners.Count){throw 'Inference runner is loading or loaded; restart refused without interruption'}
 Copy-Item -LiteralPath $metaFile -Destination (Join-Path $rootPath ('logs\service-before-'+[Guid]::NewGuid().ToString()+'.json'))
 Stop-Process -Id $meta.pid
}
$settings=@{
 OLLAMA_HOST='127.0.0.1:11435';OLLAMA_MODELS=(Join-Path $rootPath 'models');
 OLLAMA_NO_CLOUD='1';OLLAMA_NOPRUNE='1';OLLAMA_NUM_PARALLEL='1';
 OLLAMA_MAX_LOADED_MODELS='1';OLLAMA_MAX_QUEUE='2';OLLAMA_LOAD_TIMEOUT='15m';
 OLLAMA_CONTEXT_LENGTH='65536';OLLAMA_KEEP_ALIVE='30m';
 LLAMA_ARG_CTX_CHECKPOINTS='4';LLAMA_ARG_CACHE_RAM='512';
 TEMP=(Join-Path $rootPath 'tmp');TMP=(Join-Path $rootPath 'tmp')
}
if(-not(Test-Path -LiteralPath $settings.OLLAMA_MODELS)){throw 'Installed model store missing; no download attempted'}
$previous=@{};foreach($key in $settings.Keys){$previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process')}
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
try{
 foreach($key in $settings.Keys){[Environment]::SetEnvironmentVariable($key,$settings[$key],'Process')}
 $process=Start-Process -FilePath $exe -ArgumentList 'serve' -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $rootPath ('logs\ollama-cache-'+$stamp+'.stdout.log')) -RedirectStandardError (Join-Path $rootPath ('logs\ollama-cache-'+$stamp+'.stderr.log'))
 for($i=0;$i -lt 60;$i++){
  if($process.HasExited){throw 'Isolated Ollama startup failed; inspect its unique log'}
  try{$version=Invoke-RestMethod -Uri 'http://127.0.0.1:11435/api/version' -NoProxy -TimeoutSec 1;break}catch{Start-Sleep -Milliseconds 250}
 }
 if(-not $version){throw 'Isolated Ollama readiness deadline exceeded'}
 $bound=Get-NetTCPConnection -LocalPort 11435 -State Listen
 if($bound.OwningProcess -notcontains $process.Id){throw 'Different process owns port 11435; no ownership receipt written'}
 $record=@{pid=$process.Id;port=11435;models=$settings.OLLAMA_MODELS;context=65536;
  keepAlive='30m';loadTimeout='15m';cloudDisabled=$true;automaticPrune=$false;
  contextCheckpoints=4;cacheRamMiB=512;startedAt=[DateTime]::UtcNow.ToString('o');
  stderrLog=(Join-Path $rootPath ('logs\ollama-cache-'+$stamp+'.stderr.log'));version=$version.version}
 [IO.File]::WriteAllText($metaFile,($record | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
 Write-Output ($record | ConvertTo-Json)
}finally{foreach($key in $previous.Keys){[Environment]::SetEnvironmentVariable($key,$previous[$key],'Process')}}

