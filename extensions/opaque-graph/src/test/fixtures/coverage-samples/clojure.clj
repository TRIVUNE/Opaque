(defn mix [mixer input gain]
  (let [sum (reduce (fn [acc s] (+ acc (* s gain))) 0 input)]
    (swap! mixer assoc :last sum)
    (if (> sum 1)
      (clamp sum)
      (let [f (fn [x] (* x gain))
            y (/ sum 2)]
        (f y)))))
