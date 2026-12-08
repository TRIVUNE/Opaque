type mixer = { mutable last : float }

let mix m input gain =
  let sum = List.fold_left (fun acc s -> acc +. s *. gain) 0.0 input in
  m.last <- sum;
  let f = fun x -> x *. gain in
  let y = sum /. 2.0 in
  f y
