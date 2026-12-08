float mix(float[] input, int n, float gain)
{
    float sum = 0.0;
    for (int i = 0; i < n; i++)
    {
        sum += input[i] * gain;
    }
    if (sum > 1.0)
    {
        return Clamp(sum);
    }
    float y = sum / 2.0;
    return y;
}
