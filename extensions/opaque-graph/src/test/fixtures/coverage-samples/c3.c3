struct Mixer
{
	double last;
}

fn double Mixer.mix(&self, double[] input, double gain)
{
	double sum = 0;
	foreach (s : input)
	{
		sum += s * gain;
	}
	self.last = sum;
	if (sum > 1)
	{
		return clamp(sum);
	}
	double y = sum / 2;
	return y;
}
