-module(mixer).
-export([mix/2]).

mix(Input, Gain) ->
    Sum = lists:foldl(fun(S, Acc) -> Acc + S * Gain end, 0, Input),
    F = fun(X) -> X * Gain end,
    Y = Sum / 2,
    F(Y).
