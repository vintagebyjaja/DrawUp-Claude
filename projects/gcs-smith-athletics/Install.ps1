param(
    [string]$RevitPath = "$env:ProgramFiles\Autodesk\Revit 2026"
)
$ErrorActionPreference = 'Stop'
if (Get-Process -Name Revit -ErrorAction SilentlyContinue) {
    throw 'Save your work and exit all Revit windows before updating the add-in. Then rerun this installer.'
}
if (!(Test-Path (Join-Path $RevitPath 'RevitAPI.dll'))) {
    throw 'Revit 2026 was not found. Supply its installation directory using -RevitPath.'
}
$install = Join-Path $env:APPDATA 'Autodesk\Revit\Addins\2026'
$assemblyDir = Join-Path $install 'SmithExisting'
$compiled = Join-Path $PSScriptRoot 'precompiled\SmithExisting.dll'
if (Test-Path -LiteralPath $compiled -PathType Leaf) {
    New-Item -ItemType Directory -Path $assemblyDir -Force | Out-Null
    $installedDll = Join-Path $assemblyDir 'SmithExisting.dll'
    Copy-Item -LiteralPath $compiled -Destination $installedDll -Force
    Unblock-File -LiteralPath $installedDll
} else {
    if (!(Get-Command dotnet -ErrorAction SilentlyContinue) -or !(dotnet --list-sdks)) {
        throw 'Download the full SmithExisting.zip with the precompiled add-in, or install the Microsoft .NET 8 SDK to build from source.'
    }
    $project = Join-Path $PSScriptRoot 'SmithExisting.csproj'
    dotnet build $project -c Release -o $assemblyDir "-p:RevitPath=$RevitPath"
    if ($LASTEXITCODE -ne 0) { throw 'The add-in build failed.' }
}
$assembly = [System.Security.SecurityElement]::Escape((Join-Path $assemblyDir 'SmithExisting.dll'))
@"
<?xml version="1.0" encoding="utf-8"?>
<RevitAddIns>
  <AddIn Type="Command">
    <Text>Build Smith Existing Conditions</Text>
    <Assembly>$assembly</Assembly>
    <AddInId>EF5CB382-C9B6-4B68-8BFC-031781F68E40</AddInId>
    <FullClassName>SmithExisting.BuildCommand</FullClassName>
    <VendorId>GCSA</VendorId>
  </AddIn>
</RevitAddIns>
"@ | Set-Content -Encoding UTF8 (Join-Path $install 'SmithExisting.addin')
Write-Output 'Installed. Start Revit 2026 and use Add-Ins > External Tools > Build Smith Existing Conditions.'
