class Mixer {
    var last = 0.0

    fun mix(input: List<Double>, gain: Double): Double {
        var sum = 0.0
        for (s in input) {
            sum += s * gain
        }
        this.last = sum
        if (sum > 1) {
            return clamp(sum)
        }
        val f = { x: Double -> x * gain }
        val y = sum / 2
        return f(y)
    }
}
