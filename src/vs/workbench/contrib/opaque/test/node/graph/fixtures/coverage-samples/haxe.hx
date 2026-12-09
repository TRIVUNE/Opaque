class Mixer {
  var last:Float = 0;

  public function mix(input:Array<Float>, gain:Float):Float {
    var sum = 0.0;
    this.last = sum;
    if (sum > 1) {
      return clamp(sum);
    }
    var y = sum / 2;
    return y;
  }
}
