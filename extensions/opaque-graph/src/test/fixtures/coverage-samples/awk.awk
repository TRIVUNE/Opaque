function mix(input, n, gain,    sum, i, y) {
    sum = 0
    for (i = 1; i <= n; i++) {
        sum += input[i] * gain
    }
    if (sum > 1) {
        return clamp(sum)
    }
    y = sum / 2
    return y
}
