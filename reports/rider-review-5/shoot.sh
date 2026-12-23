set -e
d=reports/rider-review-5
mkdir -p "$d/shots"
for f in reports/rider-review-2/play.json reports/rider-review-3/extra.json reports/rider-review/views.json reports/rider-review/detail.json reports/rider-review-3/release.json; do
node tools/shot.mjs --url "http://127.0.0.1:4320/?skipIntro&nohud" --views "$f" --outdir "$d/shots" --size 1600x900 --wait 2500 > "$d/$(basename "$f" .json)-run.json" 2>&1
done
