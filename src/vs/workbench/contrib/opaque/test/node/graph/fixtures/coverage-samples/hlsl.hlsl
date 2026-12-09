struct Mixer {
    float last;
};

float mix(inout Mixer m, float input[4], float gain) {
    float sum = 0.0;
    for (int i = 0; i < 4; i++) {
        sum += input[i] * gain;
    }
    m.last = sum;
    if (sum > 1.0) {
        return clamp(sum, 0.0, 1.0);
    }
    float y = sum / 2.0;
    return y;
}
