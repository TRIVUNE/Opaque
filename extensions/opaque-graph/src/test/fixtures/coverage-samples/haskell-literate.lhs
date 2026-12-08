Bird-style literate Haskell.

> mix :: [Double] -> Double -> Double
> mix input gain = f y
>   where
>     sum = foldl (\acc s -> acc + s * gain) 0 input
>     f = \x -> x * gain
>     y = sum / 2
