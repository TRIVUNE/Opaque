type mixer = struct {
	last: f64,
};

fn mix(m: *mixer, input: []f64, gain: f64) f64 = {
	let sum = 0.0;
	for (let i = 0z; i < len(input); i += 1) {
		sum += input[i] * gain;
	};
	m.last = sum;
	if (sum > 1.0) {
		return clamp(sum);
	};
	const y = sum / 2.0;
	return y;
};
