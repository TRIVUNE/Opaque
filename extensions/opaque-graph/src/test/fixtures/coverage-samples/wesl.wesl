struct Mixer {
    last: f32,
}

fn mix(m: ptr<function, Mixer>, input: array<f32, 4>, gain: f32) -> f32 {
    var sum = 0.0;
    var i = 0;
    loop {
        if i >= 4 {
            break;
        }
        sum += input[i] * gain;
        continuing {
            i++;
        }
    }
    (*m).last = sum;
    if (sum > 1.0) {
        return clamp(sum, 0.0, 1.0);
    }
    let y = sum / 2.0;
    return y;
}
