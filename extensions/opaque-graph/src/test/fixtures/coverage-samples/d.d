class Mixer
{
    double last;

    double mix(double[] input, double gain)
    {
        double sum = 0;
        foreach (s; input)
        {
            sum += s * gain;
        }
        this.last = sum;
        if (sum > 1)
        {
            return clamp(sum);
        }
        auto f = (double x) => x * gain;
        immutable y = sum / 2;
        return f(y);
    }
}
