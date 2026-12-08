fn mix(ref m: Mixer, input: Span<u64>, gain: u64) -> u64 {
    let mut sum = 0;
    for s in input {
        sum += *s * gain;
    };
    m.last = sum;
    if sum > 1 {
        return clamp(sum);
    }
    let y = sum / 2;
    y
}
