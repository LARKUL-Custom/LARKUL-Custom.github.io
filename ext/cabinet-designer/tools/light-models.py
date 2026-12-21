#!/usr/bin/env python3
"""Built-in hanging and wall light models (0.64.461, Ayden 2026-12-16: "find a model and add the lights over the island").

Packs Ayden's own pendants, hanging lights and chandeliers from his SketchUp export ("CD Models" folder) the same way
tools/std-models.py packs the appliances (same .cdb format, same pack()), into models/. Ceiling lights set to
"Hanging model" draw with them (js/lights.js). Run:  python3 tools/light-models.py "<path to CD Models>"
"""
import importlib.util, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('stdmodels', os.path.join(HERE, 'std-models.py'))
std = importlib.util.module_from_spec(spec); spec.loader.exec_module(std)

# Keep in step with STD_LIGHT_MODELS in js/models.js.
NAMES = ['Light_Hanging 1', 'Light_Hanging 2', 'Light_Hanging 3', 'Light_Hanging 4', 'Light_Hanging 5', 'Light_Hanging 6',
         'Light_Hanging 7', 'Light_Hanging 8', 'Light_Hanging 9', 'Light_Hanging 10',
         'Light_Pendant 1', 'Light_Pendant 2', 'Light_Pendant 3', 'Light_Pendant 4', 'Light_Pendant 5', 'Light_Pendant 6',
         'Ceiling Light',
         # 0.64.463: wall lights (STD_WALL_LIGHT_MODELS), drawn by the Wall lights presets (js/fixtures.js).
         'Lamp Sconce', 'Light_Wall_Sconce', 'Bullet Sconce', 'Antique Sconce', 'Coastal Sconce 1', 'Coastal Sconce 2',
         'Half Round Sconce', 'Library Sconce', 'Rustic 1 Lamp Sconce', 'Rustic 2 Lamp Sconce', 'Sconce 1', 'Sconce 2', 'Sconce_Brown',
         'Wall Mount Lantern', 'library light', 'Light_Vanity 4 Bulb', 'Light_Vanity 4 Bulb Vertical']

def main():
  src = sys.argv[1] if len(sys.argv) > 1 else 'CD Models'
  out = os.path.join(HERE, '..', 'models'); total = 0
  for n in NAMES:
    b = std.pack(src, n); open(os.path.join(out, std.slug(n) + '.cdb'), 'wb').write(b); total += len(b)
    print('%-24s %6d KB' % (n, len(b) // 1024))
  print('total %.1f MB' % (total / 1048576))

if __name__ == '__main__':
  main()
