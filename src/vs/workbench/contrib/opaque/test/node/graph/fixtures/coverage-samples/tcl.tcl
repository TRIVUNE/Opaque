proc mix {input gain} {
    set sum 0
    foreach s $input {
        set sum [expr {$sum + $s * $gain}]
    }
    if {$sum > 1} {
        return [clamp $sum]
    }
    set y [expr {$sum / 2}]
    return $y
}
