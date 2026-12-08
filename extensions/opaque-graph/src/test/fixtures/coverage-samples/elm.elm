module Mixer exposing (mix)


mix : List Float -> Float -> Float
mix input gain =
    let
        sum =
            List.foldl (\s acc -> acc + s * gain) 0 input

        f =
            \x -> x * gain

        y =
            sum / 2
    in
    f y
