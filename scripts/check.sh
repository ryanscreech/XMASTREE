#!/bin/sh
# Run only the existing offline component tests. No downloads or device calls.
set -eu
cd "$(dirname "$0")/../visualizer"
python3 -B -m unittest -v test_shows test_scenes
node test_simulator.cjs
node test_wall.cjs
node --check tree.js
for module in wall.js inspector.js studio.js
do
  if test -f "$module"
  then
    node --check "$module"
  fi
done
