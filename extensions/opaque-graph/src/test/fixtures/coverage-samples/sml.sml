fun mix input gain =
  let
    val sum = foldl (fn (s, acc) => acc + s * gain) 0.0 input
    val f = fn x => x * gain
    val y = sum / 2.0
  in
    f y
  end
