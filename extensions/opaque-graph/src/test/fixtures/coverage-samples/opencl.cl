typedef struct { float last; } Mixer;

float mix(__global Mixer *m, __global const float *input, int n, float gain) {
    float sum = 0;
    for (int i = 0; i < n; i++) {
        sum += input[i] * gain;
    }
    m->last = sum;
    if (sum > 1) {
        return clamp(sum, 0.0f, 1.0f);
    }
    float y = sum / 2;
    return y;
}
