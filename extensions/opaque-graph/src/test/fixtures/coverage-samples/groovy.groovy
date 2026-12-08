class Mixer {
    double last

    double mix(List<Double> input, double gain) {
        double sum = 0
        for (s in input) {
            sum += s * gain
        }
        this.last = sum
        if (sum > 1) {
            return clamp(sum)
        }
        def f = { x -> x * gain }
        def y = sum / 2
        return f(y)
    }
}
