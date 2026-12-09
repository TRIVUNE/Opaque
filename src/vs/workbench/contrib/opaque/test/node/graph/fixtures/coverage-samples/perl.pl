sub mix {
    my ($self, $input, $gain) = @_;
    my $sum = 0;
    for my $s (@$input) {
        $sum += $s * $gain;
    }
    $self->{last} = $sum;
    if ($sum > 1) {
        return clamp($sum);
    }
    my $f = sub { my ($x) = @_; return $x * $gain; };
    my $y = $sum / 2;
    return $f->($y);
}
