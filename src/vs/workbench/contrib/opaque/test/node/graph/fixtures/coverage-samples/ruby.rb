class Mixer
  def mix(input, gain)
    sum = 0
    input.each do |s|
      sum += s * gain
    end
    @last = sum
    return clamp(sum) if sum > 1
    f = ->(x) { x * gain }
    y = sum / 2
    f.call(y)
  end
end
