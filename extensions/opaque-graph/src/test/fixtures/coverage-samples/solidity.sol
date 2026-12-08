contract Mixer {
    uint public last;

    function mix(uint[] memory input, uint gain) public returns (uint) {
        uint sum = 0;
        for (uint i = 0; i < input.length; i++) {
            sum += input[i] * gain;
        }
        last = sum;
        if (sum > 1) {
            return clamp(sum);
        }
        uint y = sum / 2;
        return y;
    }
}
