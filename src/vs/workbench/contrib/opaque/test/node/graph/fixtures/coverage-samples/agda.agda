module Mixer where

open import Data.Float
open import Data.List

mix : List Float → Float → Float
mix input gain = f y
  where
    sum = foldl (λ acc s → acc + s * gain) 0.0 input
    f = λ x → x * gain
    y = sum ÷ 2.0
