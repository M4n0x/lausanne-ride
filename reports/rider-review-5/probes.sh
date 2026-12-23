set -e
d=reports/rider-review-5
p=reports/rider-review-3
q=reports/rider-review-4
m=$1; out=$2; mkdir -p $out
node $q/check.mjs $m >$out/digits.txt
node $d/left.mjs $m >>$out/digits.txt
node $p/grip.mjs $m >$out/grip.txt
node $d/angles.mjs "$PWD/$m" >$out/angles.txt
node $p/transfer.mjs "$PWD/$m" >$out/transfer.txt
node reports/rider-fix/r5/armprobe.mjs $m >$out/armprobe.txt
node $q/study-contact.mjs $m >$out/contact.txt
node $p/sweep.mjs $m >$out/sweep-R.txt
node $d/left-sweep.mjs $m >$out/sweep-L.txt
