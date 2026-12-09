function TMixer.Mix(Input: array of Double; Gain: Double): Double;
var
  Sum, S, Y: Double;
  F: TFunc<Double, Double>;
begin
  Sum := 0;
  for S in Input do
    Sum := Sum + S * Gain;
  Self.Last := Sum;
  if Sum > 1 then
    Exit(Clamp(Sum));
  F := function(X: Double): Double
  begin
    Result := X * Gain;
  end;
  Y := Sum / 2;
  Result := F(Y);
end;
