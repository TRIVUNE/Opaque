local record Mixer
  last: number
end

function Mixer:mix(input: {number}, gain: number): number
  local sum = 0
  for _, s in ipairs(input) do
    sum = sum + s * gain
  end
  self.last = sum
  if sum > 1 then
    return clamp(sum)
  end
  local f = function(x: number): number return x * gain end
  local y = sum / 2
  return f(y)
end
