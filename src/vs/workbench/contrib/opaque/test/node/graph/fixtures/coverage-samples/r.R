mix <- function(state, input, gain) {
  sum <- 0
  for (s in input) {
    sum <- sum + s * gain
  }
  state$last <- sum
  if (sum > 1) {
    return(clamp(sum))
  }
  f <- function(x) x * gain
  y <- local(sum / 2)
  f(y)
}
