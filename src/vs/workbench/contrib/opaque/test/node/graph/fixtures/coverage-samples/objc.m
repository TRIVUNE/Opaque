@implementation Mixer

- (double)mix:(NSArray<NSNumber *> *)input gain:(double)gain {
    double sum = 0;
    for (NSNumber *s in input) {
        sum += s.doubleValue * gain;
    }
    self.last = sum;
    if (sum > 1) {
        return clamp(sum);
    }
    double (^f)(double) = ^(double x) { return x * gain; };
    double y = sum / 2;
    return f(y);
}

@end
