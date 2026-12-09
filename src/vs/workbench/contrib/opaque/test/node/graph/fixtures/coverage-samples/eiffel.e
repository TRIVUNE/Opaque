class MIXER

feature

	last: REAL_64

	mix (input: ARRAY [REAL_64]; gain: REAL_64): REAL_64
		local
			sum, y: REAL_64
		do
			sum := 0
			across input as s loop
				sum := sum + s.item * gain
			end
			last := sum
			if sum > 1 then
				Result := clamp (sum)
			else
				y := sum / 2
				Result := y
			end
		end

end
