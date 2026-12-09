class Mixer
  var last: F64 = 0

  fun ref mix(input: Array[F64], gain: F64): F64 =>
    var sum: F64 = 0
    for s in input.values() do
      sum = sum + (s * gain)
    end
    this.last = sum
    if sum > 1 then
      return clamp(sum)
    end
    let f = {(x: F64): F64 => x * gain}
    let y = sum / 2
    f(y)
