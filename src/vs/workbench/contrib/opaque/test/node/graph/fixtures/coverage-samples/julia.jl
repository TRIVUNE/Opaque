function mix(m::Mixer, input, gain)
    sum = 0.0
    for s in input
        sum += s * gain
    end
    m.last = sum
    if sum > 1
        return clamp(sum)
    end
    f = x -> x * gain
    y = let half = sum / 2
        half
    end
    return f(y)
end
