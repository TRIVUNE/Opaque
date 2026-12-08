mix = lambda input: [float], gain: float -> float {
    sum = sum([s * gain for s in input])
    f = lambda x: float -> float {
        x * gain
    }
    y = sum / 2
    f(y)
}
