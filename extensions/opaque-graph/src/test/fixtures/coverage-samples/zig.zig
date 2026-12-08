const Mixer = struct {
    last: f64 = 0,

    fn mix(self: *Mixer, input: []const f64, gain: f64) f64 {
        var sum: f64 = 0;
        for (input) |s| {
            sum += s * gain;
        }
        self.last = sum;
        if (sum > 1) {
            return clamp(sum);
        }
        const y = sum / 2;
        return y;
    }
};
