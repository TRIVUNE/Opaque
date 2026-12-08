class Mixer {
    var last = 0.0

    func mix(input: [Double], gain: Double) -> Double {
        var sum = 0.0
        for s in input {
            sum += s * gain
        }
        self.last = sum
        if sum > 1 {
            return clamp(sum)
        }
        let f = { (x: Double) in x * gain }
        let y = sum / 2
        return f(y)
    }
}
