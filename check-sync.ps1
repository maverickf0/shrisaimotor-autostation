$shell = New-Object -ComObject Shell.Application

$paths = @(
    "C:\Users\MANAV\OneDrive\Desktop",
    "C:\Users\MANAV\OneDrive\Desktop\priceChart",
    "C:\Users\MANAV\OneDrive\Desktop\priceChart\dist-release",
    "C:\Users\MANAV\OneDrive\Desktop\priceChart\dist",
    "C:\Users\MANAV\OneDrive\Desktop\priceChart\src"
)

foreach ($p in $paths) {
    $parent = Split-Path $p -Parent
    $leaf = Split-Path $p -Leaf
    $folder = $shell.Namespace($parent)
    $item = $folder.ParseName($leaf)
    if ($item) {
        $avail = $folder.GetDetailsOf($item, 312)
        $status = $folder.GetDetailsOf($item, 313)
        Write-Host ("{0} => Availability: '{1}'" -f $p, $avail)
    } else {
        Write-Host ("{0} => Not found in shell" -f $p)
    }
}
