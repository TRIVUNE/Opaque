package main

type Mixer struct{ last float64 }

func (m *Mixer) mix(input []float64, gain float64) float64 {
	sum := 0.0
	for _, s := range input {
		sum += s * gain
	}
	m.last = sum
	if sum > 1 {
		return clamp(sum)
	}
	f := func(x float64) float64 { return x * gain }
	y := sum / 2
	return f(y)
}
