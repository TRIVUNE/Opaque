contract Mixer {
    last: Int = 0;

    fun mix(input: map<Int, Int>, n: Int, gain: Int): Int {
        let sum: Int = 0;
        let i: Int = 0;
        while (i < n) {
            sum += input.get(i)!! * gain;
            i += 1;
        }
        self.last = sum;
        if (sum > 1) {
            return clamp(sum);
        }
        let y: Int = sum / 2;
        return y;
    }
}
