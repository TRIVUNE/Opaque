Mix := function(mixer, input, gain)
    local sum, s, f, y;
    sum := 0;
    for s in input do
        sum := sum + s * gain;
    od;
    mixer.last := sum;
    if sum > 1 then
        return Clamp(sum);
    fi;
    f := x -> x * gain;
    y := sum / 2;
    return f(y);
end;
