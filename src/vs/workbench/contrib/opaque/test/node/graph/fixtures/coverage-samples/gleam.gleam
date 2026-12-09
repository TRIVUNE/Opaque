import gleam/list

pub fn mix(input: List(Float), gain: Float) -> Float {
  let sum = list.fold(input, 0.0, fn(acc, s) { acc +. s *. gain })
  let f = fn(x) { x *. gain }
  let y = sum /. 2.0
  f(y)
}
