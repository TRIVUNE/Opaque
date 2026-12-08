mix() {
  local input=$1 gain=$2 sum=0
  for s in $input; do
    (( sum += s * gain ))
  done
  last=$sum
  if (( sum > 1 )); then
    clamp "$sum"
    return
  fi
  local y=$(( sum / 2 ))
  echo "$y"
}
