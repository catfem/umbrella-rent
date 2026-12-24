#!/bin/sh
# Everything a board maker asks for, from the board file: sh hardware/pcb/export.sh
set -e
cd "$(dirname "$0")"
rm -rf order && mkdir -p order/gerbers
kicad-cli pcb export gerbers --layers F.Cu,B.Cu,F.Paste,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts --no-x2 --subtract-soldermask -o order/gerbers ckasa-node.kicad_pcb >/dev/null
kicad-cli pcb export drill --format excellon --excellon-separate-th -o order/gerbers/ ckasa-node.kicad_pcb >/dev/null
kicad-cli pcb export pos --format csv --units mm --side front -o order/pos.csv ckasa-node.kicad_pcb >/dev/null
/usr/bin/python3 order_files.py
rm -rf order/gerbers order/pos.csv
ls order
