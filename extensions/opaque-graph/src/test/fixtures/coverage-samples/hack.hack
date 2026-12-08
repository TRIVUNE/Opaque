class Mixer {
  private float $last = 0.0;

  public function mix(vec<float> $input, float $gain): float {
    $sum = 0.0;
    foreach ($input as $s) {
      $sum += $s * $gain;
    }
    $this->last = $sum;
    if ($sum > 1.0) {
      return clamp($sum);
    }
    $f = $x ==> $x * $gain;
    $y = $sum / 2;
    return $f($y);
  }
}
