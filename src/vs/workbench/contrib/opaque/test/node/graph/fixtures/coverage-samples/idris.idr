mix : List Double -> Double -> Double
mix input gain = f y
  where
    sum : Double
    sum = foldl (\acc, s => acc + s * gain) 0 input
    f : Double -> Double
    f = \x => x * gain
    y : Double
    y = sum / 2
