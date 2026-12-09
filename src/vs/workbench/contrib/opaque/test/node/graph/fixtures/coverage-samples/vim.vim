function! Mixer.Mix(input, gain) dict abort
  let sum = 0
  for s in a:input
    let sum += s * a:gain
  endfor
  let self.last = sum
  if sum > 1
    return Clamp(sum)
  endif
  let F = {x -> x * a:gain}
  let y = sum / 2
  return F(y)
endfunction
