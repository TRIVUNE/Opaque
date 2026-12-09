struct Mixer {
mut:
	last f64
}

fn (mut m Mixer) mix(input []f64, gain f64) f64 {
	mut sum := 0.0
	for s in input {
		sum += s * gain
	}
	m.last = sum
	if sum > 1 {
		return clamp(sum)
	}
	f := fn [gain] (x f64) f64 {
		return x * gain
	}
	y := sum / 2
	return f(y)
}
