set -e
cd "$(dirname "$0")"
for f in 02-stop-first 04-stop-left 42-grip ridge 40-lock-right 49-push-bar saddle saddle-top push walk-back 29-dismount-4 left-brake lock-left left-rest; do
magick montage before/$f.png after/$f.png -tile 2 -geometry 540x304+1+1 $f.jpg
done
magick 02*.jpg 04*.jpg 42*.jpg ridge.jpg 40*.jpg 49*.jpg -append hands.jpg
magick saddle*.jpg push.jpg walk-back.jpg 29*.jpg -append walk.jpg
magick left-rest.jpg left-brake.jpg lock-left.jpg -append lever.jpg
magick montage shots/{15,16,17,18,26,27,43,44,56,57,58}*.png -tile 3 -geometry 360x204+1+1 other.jpg
magick montage shots/{19,20,21,22,23,24,29,30,31}*.png -tile 3 -geometry 360x204+1+1 stairs.jpg
magick montage before/02-stop-first.png after/02-stop-first.png -crop 840x310+380+590 -tile 1 -geometry +0+1 cockpit.png
