define double @mix(ptr %m, ptr %input, i64 %n, double %gain) {
entry:
  br label %loop

loop:
  %i = phi i64 [ 0, %entry ], [ %i.next, %body ]
  %sum = phi double [ 0.0, %entry ], [ %sum.next, %body ]
  %done = icmp sge i64 %i, %n
  br i1 %done, label %exit, label %body

body:
  %p = getelementptr double, ptr %input, i64 %i
  %s = load double, ptr %p
  %scaled = fmul double %s, %gain
  %sum.next = fadd double %sum, %scaled
  %i.next = add i64 %i, 1
  br label %loop

exit:
  store double %sum, ptr %m
  %big = fcmp ogt double %sum, 1.0
  br i1 %big, label %high, label %low

high:
  %c = call double @clamp(double %sum)
  ret double %c

low:
  %y = fdiv double %sum, 2.0
  ret double %y
}
