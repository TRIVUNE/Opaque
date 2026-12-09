class Mixer {
  last = 0;

  function mix(input, gain) {
    local sum = 0;
    foreach (s in input) {
      sum += s * gain;
    }
    this.last = sum;
    if (sum > 1) {
      return clamp(sum);
    }
    local f = @(x) x * gain;
    local y = sum / 2;
    return f(y);
  }
}
