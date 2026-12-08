public class Mixer {
    private Double last;

    public Double mix(List<Double> input, Double gain) {
        Double sum = 0;
        for (Double s : input) {
            sum += s * gain;
        }
        this.last = sum;
        if (sum > 1) {
            return clamp(sum);
        }
        Double y = sum / 2;
        return y;
    }
}
