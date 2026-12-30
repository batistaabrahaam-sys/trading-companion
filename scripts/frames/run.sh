#!/bin/bash
# Makes the pictures of the profile frames again (public/frames and public/flags). Takes about 15 minutes.
#   python3 -m venv v && v/bin/pip install bpy scikit-image scipy pillow
#   npm pack flag-icons && tar xzf flag-icons-*.tgz     (MIT licence, gives package/flags)
# Run from this folder. The steps are left in f/.
set -e
P=v/bin/python; F=/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf; mkdir -p f
A=$(seq -s, 0 9.7778 88.1)
for w in knight spartan moto hero; do $P helm.py $w $A f/$w- 480 72 .0125; done
$P ring.py wheel 16 f/wheel- 400 48
$P ring.py leaves 28 f/leaves- 400 40
$P ring.py water 28 f/water- 400 48
$P ring.py ice 1 f/ice- 400 160
$P ring.py gold 1 f/gold- 400 160 0 $F
$P ring.py chrome 1 f/chrome- 400 160
$P fx.py fire electric neon lights ice2 newyear
$P penguin.py
for w in snake peak shark; do $P beasts.py $w f/$w-00.png 520 160; done
$P pack.py ../../public
node flags.mjs
