class Mixer
  @last = 0.0

  def mix(input, gain)
    sum = 0.0
    input.each do |s|
      sum += s * gain
    end
    @last = sum
    return clamp(sum) if sum > 1
    f = ->(x : Float64) { x * gain }
    y = sum / 2
    f.call(y)
  end
end
