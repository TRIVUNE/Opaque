let mix = (m, input, gain) => {
  let sum = input->Array.reduce(0.0, (acc, s) => acc +. s *. gain)
  m.last = sum
  let f = x => x *. gain
  let y = sum /. 2.0
  f(y)
}
