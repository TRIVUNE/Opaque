class Mixer {
  var last = 0.0

  def mix(input: Seq[Double], gain: Double): Double = {
    var sum = 0.0
    for (s <- input) {
      sum += s * gain
    }
    this.last = sum
    if (sum > 1) {
      return clamp(sum)
    }
    val f = (x: Double) => x * gain
    val y = sum / 2
    f(y)
  }
}
