#lang racket

(define (mix input gain)
  (define sum
    (for/fold ([acc 0]) ([s input])
      (+ acc (* s gain))))
  (define f (lambda (x) (* x gain)))
  (let ([y (/ sum 2)])
    (f y)))
