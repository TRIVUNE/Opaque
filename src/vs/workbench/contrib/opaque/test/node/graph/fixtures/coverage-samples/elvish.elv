fn mix {|input gain|
  var sum = 0
  for s $input {
    set sum = (+ $sum (* $s $gain))
  }
  if (> $sum 1) {
    put (clamp $sum)
    return
  }
  var f = {|x| * $x $gain }
  var y = (/ $sum 2)
  $f $y
}
