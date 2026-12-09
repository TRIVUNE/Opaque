{ lib }:
{
  mix = input: gain:
    let
      sum = lib.foldl' (acc: s: acc + s * gain) 0 input;
      f = x: x * gain;
      y = sum / 2;
    in
    f y;
}
