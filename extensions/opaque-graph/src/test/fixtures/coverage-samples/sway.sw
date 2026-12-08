library;

struct Mixer {
    last: u64,
}

impl Mixer {
    fn mix(ref mut self, input: Vec<u64>, gain: u64) -> u64 {
        let mut sum = 0;
        for s in input.iter() {
            sum += s * gain;
        }
        self.last = sum;
        if sum > 1 {
            return clamp(sum);
        }
        let y = sum / 2;
        y
    }
}
