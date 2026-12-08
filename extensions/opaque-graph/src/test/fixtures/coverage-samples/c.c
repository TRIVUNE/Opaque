struct Mixer { double last; };

double mix(struct Mixer *m, const double *input, int n, double gain)
{
	double sum = 0;
	for (int i = 0; i < n; i++) {
		sum += input[i] * gain;
	}
	m->last = sum;
	if (sum > 1) {
		return clamp(sum);
	}
	double y = sum / 2;
	return y;
}
