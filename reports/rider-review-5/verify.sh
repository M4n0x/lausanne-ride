set -eu
d=reports/rider-review-5
m=src/player/bike-model.js
diff -u -L a/$m -L b/$m "$m" "$d/bike-model.js" >$d/proposed.patch || test $? = 1
git apply --check "$d/proposed.patch"
echo "git apply --check passed"
box=$(mktemp -d "$d"/test-copy.XXXXXXXX)
trap 'rm -rf "$box"' EXIT
mkdir -p "$box/test"
cp -R src "$box/src"
cp test/bike-model.test.js test/flyover.test.js "$box/test/"
ln -s "$PWD/public" "$box/public"
git apply --directory="$box" "$d/proposed.patch"
cmp "$box/$m" "$d/bike-model.js"
echo "git apply in isolated copy matches candidate"
(cd "$box" && node --test test/bike-model.test.js && node --test test/flyover.test.js)
