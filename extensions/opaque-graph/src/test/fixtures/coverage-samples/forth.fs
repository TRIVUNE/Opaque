: mix {: input n f: gain -- r :}
  0e n 0 ?do input i floats + f@ gain f* f+ loop
  fdup 1e f> if clamp exit then
  2e f/ ;
