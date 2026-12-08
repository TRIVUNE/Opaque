function mix(input, n, gain) {
    var sum = 0;
    for (var i = 0; i < n; i++) {
        sum += input[i] * gain;
    }
    if (sum > 1) {
        return clamp(sum);
    }
    var y = sum / 2;
    return y;
}
