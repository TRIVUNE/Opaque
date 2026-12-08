struct Mixer {
	double last;

	__device__ double mix(const double *input, int n, double gain) {
		double sum = 0;
		for (int i = 0; i < n; i++) {
			sum += input[i] * gain;
		}
		this->last = sum;
		if (sum > 1) {
			return clamp(sum);
		}
		auto f = [gain](double x) { return x * gain; };
		const double y = sum / 2;
		return f(y);
	}
};
