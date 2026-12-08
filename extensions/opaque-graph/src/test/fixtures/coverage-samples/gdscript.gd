extends Node

var last := 0.0


func mix(input: Array, gain: float) -> float:
	var sum := 0.0
	for s in input:
		sum += s * gain
	self.last = sum
	if sum > 1:
		return clamp(sum)
	var f := func(x): return x * gain
	var y := sum / 2
	return f.call(y)
