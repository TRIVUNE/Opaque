fun mix(input : list<float64>, gain : float64) : float64
  val sum = input.foldl(0.0, fn(acc, s) acc + s * gain)
  if sum > 1.0 then return clamp(sum)
  val f = fn(x) x * gain
  val y = sum / 2.0
  f(y)
