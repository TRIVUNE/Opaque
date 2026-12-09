class Mixer {
	double last = 0;

public:
	double mix(const std::vector<double> &input, double gain) {
		double sum = 0;
		for (double s : input) {
			sum += s * gain;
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
