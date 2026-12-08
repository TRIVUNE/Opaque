local mix(input, gain) =
  local sum = std.foldl(function(acc, s) acc + s * gain, input, 0);
  local f = function(x) x * gain;
  local y = sum / 2;
  f(y);

{ result: mix([1, 2], 0.5) }
