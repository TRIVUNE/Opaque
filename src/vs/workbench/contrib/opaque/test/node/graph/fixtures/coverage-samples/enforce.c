class Mixer
{
	float last;

	float Mix(array<float> input, float gain)
	{
		float sum = 0;
		foreach (float s : input)
		{
			sum += s * gain;
		}
		this.last = sum;
		if (sum > 1)
		{
			return Clamp(sum);
		}
		float y = sum / 2;
		return y;
	}
}
