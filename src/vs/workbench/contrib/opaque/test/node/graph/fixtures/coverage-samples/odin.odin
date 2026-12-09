package mixer

Mixer :: struct {
	last: f64,
}

mix :: proc(m: ^Mixer, input: []f64, gain: f64) -> f64 {
	sum := 0.0
	for s in input {
		sum += s * gain
	}
	m.last = sum
	if sum > 1 {
		return clamp(sum)
	}
	y := sum / 2
	return y
}
