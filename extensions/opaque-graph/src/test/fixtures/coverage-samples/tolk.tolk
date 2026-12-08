struct Mixer {
    last: int
}

fun Mixer.mix(mutate self, input: tuple, n: int, gain: int): int {
    var sum = 0;
    var i = 0;
    repeat (n) {
        sum += input.get(i) * gain;
        i += 1;
    }
    self.last = sum;
    if (sum > 1) {
        return clamp(sum);
    }
    val y = sum / 2;
    return y;
}
