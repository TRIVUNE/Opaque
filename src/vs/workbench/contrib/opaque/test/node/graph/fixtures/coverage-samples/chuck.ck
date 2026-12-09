class Mixer {
    float last;

    fun float mix(float input[], float gain) {
        0.0 => float sum;
        for (0 => int i; i < input.size(); i++) {
            input[i] * gain +=> sum;
        }
        sum => this.last;
        if (sum > 1) {
            return clamp(sum);
        }
        sum / 2 => float y;
        return y;
    }
}
