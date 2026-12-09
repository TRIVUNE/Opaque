function r = mix(obj, input, gain)
    sum = 0;
    for s = input
        sum = sum + s * gain;
    end
    obj.last = sum;
    if sum > 1
        r = clamp(sum);
        return
    end
    f = @(x) x * gain;
    y = sum / 2;
    r = f(y);
end
