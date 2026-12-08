class Mixer:
    def mix(self, input, gain):
        sum = 0
        for s in input:
            sum += s * gain
        self.last = sum
        if sum > 1:
            return clamp(sum)
        f = lambda x: x * gain
        y = sum / 2
        return f(y)
