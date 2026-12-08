program mixer

ss main {
    state idle {
        when () {
        } state idle
    }
}

double mix(double input[4], double gain)
{
    double sum = 0;
    double y;
    int i;
    for (i = 0; i < 4; i++) {
        sum += input[i] * gain;
    }
    if (sum > 1) {
        return clamp(sum);
    }
    y = sum / 2;
    return y;
}
