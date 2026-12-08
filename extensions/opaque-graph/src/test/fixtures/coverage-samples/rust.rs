struct Mixer {
    last: f64,
}

impl Mixer {
    fn mix(&mut self, input: &[f64], gain: f64) -> f64 {
        let mut sum = 0.0;
        for s in input {
            sum += s * gain;
        }
        self.last = sum;
        if sum > 1.0 {
            return clamp(sum);
        }
        let f = |x: f64| x * gain;
        let y = sum / 2.0;
        f(y)
    }
}
