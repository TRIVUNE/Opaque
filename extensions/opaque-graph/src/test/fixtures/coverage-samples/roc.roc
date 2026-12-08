mix = |input, gain|
    sum = List.walk(input, 0, |acc, s| acc + s * gain)
    f = |x| x * gain
    y = sum / 2
    f(y)
