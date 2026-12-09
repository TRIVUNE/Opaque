struct Mixer:
    var last: Float64

    fn mix(self, input: List[Float64], gain: Float64) -> Float64:
        var sum: Float64 = 0
        for s in input:
            sum += s * gain
        if sum > 1:
            return clamp(sum)
        fn f(x: Float64) -> Float64:
            return x * gain
        var y = sum / 2
        return f(y)
