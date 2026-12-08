class Mixer
{
	double last;

	public double Mix(double[] input, double gain)
	{
		double sum = 0;
		foreach (var s in input)
		{
			sum += s * gain;
		}
		this.last = sum;
		if (sum > 1)
		{
			return Clamp(sum);
		}
		Func<double, double> f = x => x * gain;
		var y = sum / 2;
		return f(y);
	}
}
