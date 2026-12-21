#!/usr/bin/env python3
"""Built-in sink and faucet models (0.64.462, Ayden 2026-12-16: "go through all our mozaik sink models and find our
bathroom sinks, i also want more sink models as well").

Packs every sink and faucet in Ayden's Mozaik Appliances and Graphics library (Plumbing & Fixtures: kitchen sinks,
bathroom sinks drop-in / undermount / vessel / pedestal / wall mount, utility sinks, and all the faucets) that
tools/std-models.py did not already ship, from his SketchUp export ("CD Models" folder), the same way (same .cdb
format, same pack()), into models/. js/fixtures.js (FIXT_LIB, STD_OF, FAUCETS) says which preset draws with which.
Run:  python3 tools/sink-models.py "<path to CD Models>"
"""
import importlib.util, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('stdmodels', os.path.join(HERE, 'std-models.py'))
std = importlib.util.module_from_spec(spec); spec.loader.exec_module(std)

# Keep in step with STD_SINK_MODELS in js/models.js.
NAMES = [
  # Kitchen sinks
  'Triple Drop In Sink', 'Double Drop In Sink 70-30', 'Bar Drop In Sink', 'Undermount Double Sink 70-30',
  'Undermount Bar Sink Round', 'Undermount Zero Radius Bar', 'Farm House Modern', 'Apron Stainless 2',
  'Sink Composite Small', 'Sink Composite Medium', 'Sink Composite Large', 'Sink Composite Double',
  # Bathroom sinks
  'Drop In Vanity Square', 'Undermount Vanity Square', 'Vanity Sink', 'Sink_Pedestal', 'Sink_Wall Mount',
] + ['Sink_Vessel %d' % i for i in range(1, 18)] + [
  # Utility sinks
  'Utility Sink', 'Scullery Sink',
  # Faucets
  'Faucet_Kitchen 2', 'Faucet_Kitchen 3', 'Faucet_Kitchen 6', 'Faucet_Kitchen 8', 'Faucet_Pot Filler 2', 'Faucet_Pot Filler 3',
  'Faucet_Vanity 2', 'Faucet_Vanity 3', 'Faucet_Vanity 4', 'Faucet_Vanity 6', 'Faucet_Vanity 7', 'Faucet_Vanity 8',
  'Faucet_Vessel 1', 'Faucet_Vessel 2', 'Faucet_Vessel 3',
  'Faucet_Wall Mount 1', 'Faucet_Wall Mount 2', 'Faucet_Wall Mount 3', 'Faucet_Wall Mount 4', 'Riobel Faucet',
]

def main():
  src = sys.argv[1] if len(sys.argv) > 1 else 'CD Models'
  out = os.path.join(HERE, '..', 'models'); total = 0
  for n in NAMES:
    b = std.pack(src, n); open(os.path.join(out, std.slug(n) + '.cdb'), 'wb').write(b); total += len(b)
    print('%-32s %6d KB' % (n, len(b) // 1024))
  print('%d models, total %.1f MB' % (len(NAMES), total / 1048576))

if __name__ == '__main__':
  main()
