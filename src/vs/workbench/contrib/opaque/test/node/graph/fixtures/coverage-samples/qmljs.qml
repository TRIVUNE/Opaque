import QtQuick

Item {
    property real last: 0

    function mix(input, gain) {
        let sum = 0;
        for (const s of input) {
            sum += s * gain;
        }
        this.last = sum;
        if (sum > 1) {
            return clamp(sum);
        }
        const f = x => x * gain;
        const y = sum / 2;
        return f(y);
    }
}
