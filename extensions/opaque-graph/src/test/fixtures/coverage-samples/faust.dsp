import("stdfaust.lib");

mix(input, gain) = f(y)
with {
    total = input * gain;
    f = \(x).(x * gain);
    y = total / 2;
};
