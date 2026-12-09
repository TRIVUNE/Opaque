function Mix (M : in out Mixer; Input : Float_Array; Gain : Float) return Float is
   Sum : Float := 0.0;
   Y   : Float;
begin
   for S of Input loop
      Sum := Sum + S * Gain;
   end loop;
   M.Last := Sum;
   if Sum > 1.0 then
      return Clamp (Sum);
   end if;
   Y := Sum / 2.0;
   return Y;
end Mix;
