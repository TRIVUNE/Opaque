module mixer {
  pure def mix(input: List[int], gain: int): int = {
    pure val sum = input.foldl(0, (acc, s) => acc + s * gain)
    pure def f(x: int): int = x * gain
    pure val y = sum / 2
    f(y)
  }
}
