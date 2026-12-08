package body mixer_pkg is
  function mix(input : real_vector; gain : real) return real is
    variable sum : real := 0.0;
    variable y : real;
  begin
    for i in input'range loop
      sum := sum + input(i) * gain;
    end loop;
    if sum > 1.0 then
      return clamp(sum);
    end if;
    y := sum / 2.0;
    return y;
  end function;
end package body;
