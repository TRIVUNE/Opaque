function mix(input, gain) =
    let (
        sum = scaled_sum(input, gain, 0),
        f = function (x) x * gain,
        y = sum / 2
    )
    sum > 1 ? clamp(sum) : f(y);

function scaled_sum(v, gain, i) = i < len(v) ? v[i] * gain + scaled_sum(v, gain, i + 1) : 0;
