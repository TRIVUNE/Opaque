(define-private (mix (input (list 10 uint)) (gain uint))
  (let ((sum (get total (fold add-scaled input { total: u0, gain: gain })))
        (y (/ sum u2)))
    (if (> sum u1) (clamp sum) y)))

(define-private (add-scaled (s uint) (acc { total: uint, gain: uint }))
  (merge acc { total: (+ (get total acc) (* s (get gain acc))) }))
