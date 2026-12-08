---- MODULE Mixer ----
EXTENDS Naturals, Sequences, SequencesExt

Mix(input, gain) ==
    LET sum == FoldSeq(LAMBDA s, acc : acc + s * gain, 0, input)
        f(x) == x * gain
        y == sum \div 2
    IN IF sum > 1 THEN Clamp(sum) ELSE f(y)
====
