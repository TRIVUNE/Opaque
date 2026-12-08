class Mixer {
	double last;

	double mix(double[] input, double gain) {
		double sum = 0;
		for (double s : input) {
			sum += s * gain;
		}
		this.last = sum;
		if (sum > 1) {
			return clamp(sum);
		}
		DoubleUnaryOperator f = x -> x * gain;
		double y = sum / 2;
		return f.applyAsDouble(y);
	}
}
