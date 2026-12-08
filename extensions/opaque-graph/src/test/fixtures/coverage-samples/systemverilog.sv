class Mixer;
  real last;

  function real mix(real samples[], real gain);
    real sum = 0, y;
    foreach (samples[i]) begin
      sum += samples[i] * gain;
    end
    this.last = sum;
    if (sum > 1) begin
      return clamp(sum);
    end
    y = sum / 2;
    return y;
  endfunction
endclass
