<?php
class Mixer {
    public $last = 0;

    public function mix($input, $gain) {
        $sum = 0;
        foreach ($input as $s) {
            $sum += $s * $gain;
        }
        $this->last = $sum;
        if ($sum > 1) {
            return clamp($sum);
        }
        $f = fn($x) => $x * $gain;
        $y = $sum / 2;
        return $f($y);
    }
}
