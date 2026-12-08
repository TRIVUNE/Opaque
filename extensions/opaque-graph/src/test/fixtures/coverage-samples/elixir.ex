defmodule Mixer do
  def mix(input, gain) do
    sum = Enum.reduce(input, 0, fn s, acc -> acc + s * gain end)
    f = fn x -> x * gain end
    with y <- sum / 2 do
      f.(y)
    end
  end
end
