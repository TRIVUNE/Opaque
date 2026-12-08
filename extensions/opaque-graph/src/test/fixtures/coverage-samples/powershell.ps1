function Mix($mixer, $input, $gain) {
    $sum = 0
    foreach ($s in $input) {
        $sum += $s * $gain
    }
    $mixer.Last = $sum
    if ($sum -gt 1) {
        return Clamp $sum
    }
    $f = { param($x) $x * $gain }.GetNewClosure()
    $y = $sum / 2
    & $f $y
}
