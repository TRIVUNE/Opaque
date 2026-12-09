function mix --argument-names input gain
    set -l sum 0
    for s in $input
        set sum (math $sum + $s \* $gain)
    end
    set -g last $sum
    if test $sum -gt 1
        clamp $sum
        return
    end
    set -l y (math $sum / 2)
    echo $y
end
