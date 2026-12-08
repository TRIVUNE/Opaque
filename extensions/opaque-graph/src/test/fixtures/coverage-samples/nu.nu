def mix [input: list<float>, gain: float] {
  mut sum = 0.0
  for s in $input {
    $sum += $s * $gain
  }
  if $sum > 1 {
    return (clamp $sum)
  }
  let f = {|x| $x * $gain }
  let y = $sum / 2
  do $f $y
}
