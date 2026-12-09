def mix($input; $gain):
  def f: . * $gain;
  (reduce $input[] as $s (0; . + $s * $gain)) as $sum
  | if $sum > 1 then $sum | clamp
    else ($sum / 2) as $y | $y | f
    end;
