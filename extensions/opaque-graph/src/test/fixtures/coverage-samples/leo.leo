program mixer.aleo {
    function mix(input: u32, gain: u32) -> u32 {
        let sum: u32 = 0u32;
        for i: u8 in 0u8..4u8 {
            sum = sum + input * gain;
        }
        if sum > 1u32 {
            return clamp(sum);
        }
        let y: u32 = sum / 2u32;
        return y;
    }
}
