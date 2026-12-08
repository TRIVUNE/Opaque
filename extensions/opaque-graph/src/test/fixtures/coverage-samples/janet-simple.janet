(defn mix [mixer input gain]
  (var sum 0)
  (each s input
    (+= sum (* s gain)))
  (put mixer :last sum)
  (if (> sum 1)
    (clamp sum)
    (let [f (fn [x] (* x gain))
          y (/ sum 2)]
      (f y))))
