# Verify that an output file contains exact line-by-line interleaving of two input files.
# Usage: .\verify_merged.ps1 input1.txt input2.txt result.txt
param(
    [Parameter(Mandatory = $true, Position = 0)] [string] $Input1,
    [Parameter(Mandatory = $true, Position = 1)] [string] $Input2,
    [Parameter(Mandatory = $true, Position = 2)] [string] $Output
)

$ErrorActionPreference = 'Stop'
$r1 = $null
$r2 = $null
$ro = $null
$exitCode = 0

try {
    $r1 = [System.IO.File]::OpenText((Resolve-Path -LiteralPath $Input1).ProviderPath)
    $r2 = [System.IO.File]::OpenText((Resolve-Path -LiteralPath $Input2).ProviderPath)
    $ro = [System.IO.File]::OpenText((Resolve-Path -LiteralPath $Output).ProviderPath)

    $count1 = 0
    $count2 = 0
    $lineNo = 0

    while ($true) {
        $a = $r1.ReadLine()
        $b = $r2.ReadLine()
        if ($null -eq $a -and $null -eq $b) { break }

        if ($null -ne $a) {
            ++$count1
            ++$lineNo
            $actual = $ro.ReadLine()
            if ($null -eq $actual -or $actual -cne $a) {
                throw "Content/order mismatch at output line $lineNo (expected input 1 line $count1)."
            }
        }
        if ($null -ne $b) {
            ++$count2
            ++$lineNo
            $actual = $ro.ReadLine()
            if ($null -eq $actual -or $actual -cne $b) {
                throw "Content/order mismatch at output line $lineNo (expected input 2 line $count2)."
            }
        }
    }

    if ($null -ne $ro.ReadLine()) {
        throw "Extra output begins at line $($lineNo + 1)."
    }

    Write-Host "PASS: all $lineNo output lines match exactly in content and order."
    Write-Host "Input1: $count1 lines | Input2: $count2 lines | Output: $lineNo lines"
} catch {
    Write-Host "FAIL: $($_.Exception.Message)" -ForegroundColor Red
    $exitCode = 1
} finally {
    if ($null -ne $r1) { $r1.Dispose() }
    if ($null -ne $r2) { $r2.Dispose() }
    if ($null -ne $ro) { $ro.Dispose() }
}

exit $exitCode
