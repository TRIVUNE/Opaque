class Mixer {
	last = 0;

	mix(input: number[], gain: number): number {
		let sum = 0;
		for (const s of input) {
			sum += s * gain;
		}
		this.last = sum;
		if (sum > 1) {
			return clamp(sum);
		}
		const f = (x: number) => x * gain;
		const y = sum / 2;
		return f(y);
	}
}
