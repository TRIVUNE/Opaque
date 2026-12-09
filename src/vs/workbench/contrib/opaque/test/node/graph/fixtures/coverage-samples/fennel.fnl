(fn mix [mixer input gain]
  (var sum 0)
  (each [_ s (ipairs input)]
    (set sum (+ sum (* s gain))))
  (set mixer.last sum)
  (let [f (fn [x] (* x gain))
        y (/ sum 2)]
    (f y)))
