type Mixer() =
    member val Last = 0.0 with get, set

    member this.Mix(input: float list, gain: float) =
        let mutable sum = 0.0
        for s in input do
            sum <- sum + s * gain
        this.Last <- sum
        let f = fun x -> x * gain
        let y = sum / 2.0
        f y
