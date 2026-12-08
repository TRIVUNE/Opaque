let mix = fun input gain =>
  let sum = std.array.fold_left (fun acc s => acc + s * gain) 0 input in
  let f = fun x => x * gain in
  let y = sum / 2 in
  f y
in
mix [1, 2] 0.5
