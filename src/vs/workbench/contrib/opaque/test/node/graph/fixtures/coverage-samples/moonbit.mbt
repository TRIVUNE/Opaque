struct Mixer {
  mut last : Double
}

fn Mixer::mix(self : Mixer, input : Array[Double], gain : Double) -> Double {
  let mut sum = 0.0
  for s in input {
    sum += s * gain
  }
  self.last = sum
  if sum > 1.0 {
    return clamp(sum)
  }
  let f = fn(x) { x * gain }
  let y = sum / 2.0
  f(y)
}
