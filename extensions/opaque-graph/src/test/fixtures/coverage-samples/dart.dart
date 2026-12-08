class Mixer {
  double last = 0;

  double mix(List<double> input, double gain) {
    var sum = 0.0;
    for (final s in input) {
      sum += s * gain;
    }
    this.last = sum;
    if (sum > 1) {
      return clamp(sum);
    }
    final f = (double x) => x * gain;
    final y = sum / 2;
    return f(y);
  }
}
