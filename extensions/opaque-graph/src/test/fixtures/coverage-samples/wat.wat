(module
  (func $mix (param $m i32) (param $input i32) (param $n i32) (param $gain f64) (result f64)
    (local $sum f64)
    (local $i i32)
    (local $y f64)
    (local.set $sum (f64.const 0))
    (block $done
      (loop $next
        (br_if $done (i32.ge_s (local.get $i) (local.get $n)))
        (local.set $sum
          (f64.add
            (local.get $sum)
            (f64.mul (f64.load (i32.add (local.get $input) (i32.shl (local.get $i) (i32.const 3)))) (local.get $gain))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (f64.store (local.get $m) (local.get $sum))
    (if (f64.gt (local.get $sum) (f64.const 1))
      (then (return (call $clamp (local.get $sum)))))
    (local.set $y (f64.div (local.get $sum) (f64.const 2)))
    (local.get $y)))
