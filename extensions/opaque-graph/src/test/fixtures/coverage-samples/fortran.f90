module mixer_mod
  implicit none
  type :: mixer
    real :: last
  end type mixer
contains
  function mix(m, input, gain) result(r)
    type(mixer), intent(inout) :: m
    real, intent(in) :: input(:), gain
    real :: r, sum, y
    integer :: i
    sum = 0
    do i = 1, size(input)
      sum = sum + input(i) * gain
    end do
    m%last = sum
    if (sum > 1) then
      r = clamp(sum)
      return
    end if
    y = sum / 2
    r = y
  end function mix
end module mixer_mod
