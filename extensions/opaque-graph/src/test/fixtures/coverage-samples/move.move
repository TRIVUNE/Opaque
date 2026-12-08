module 0x1::mixer {
    struct Mixer has key { last: u64 }

    fun mix(m: &mut Mixer, input: vector<u64>, gain: u64): u64 {
        let sum = 0;
        let i = 0;
        while (i < vector::length(&input)) {
            sum = sum + *vector::borrow(&input, i) * gain;
            i = i + 1;
        };
        m.last = sum;
        if (sum > 1) {
            return clamp(sum)
        };
        let f = |x| x * gain;
        let y = sum / 2;
        f(y)
    }
}
