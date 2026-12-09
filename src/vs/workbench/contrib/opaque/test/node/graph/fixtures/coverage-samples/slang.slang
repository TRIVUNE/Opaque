struct Mixer {
    float last;

    float mix(float input[4], float gain) {
        float sum = 0;
        for (int i = 0; i < 4; i++) {
            sum += input[i] * gain;
        }
        this.last = sum;
        if (sum > 1) {
            return clamp(sum, 0.0, 1.0);
        }
        let f = [gain](float x) { return x * gain; };
        let y = sum / 2;
        return f(y);
    }
}
