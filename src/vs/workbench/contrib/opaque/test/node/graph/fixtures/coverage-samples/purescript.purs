module Mixer where

import Prelude
import Data.Foldable (foldl)

mix :: Array Number -> Number -> Number
mix input gain = f y
  where
  sum = foldl (\acc s -> acc + s * gain) 0.0 input
  f = \x -> x * gain
  y = sum / 2.0
