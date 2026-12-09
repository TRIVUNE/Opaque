let mix =
      \(input : List Natural) ->
      \(gain : Natural) ->
        let sum =
              List/fold
                Natural
                input
                Natural
                (\(s : Natural) -> \(acc : Natural) -> acc + s * gain)
                0

        let f = \(x : Natural) -> x * gain

        let y = sum + 1

        in  f y

in  mix
