"""Puts only the costumes of the team into models/hall.json, without building the whole hall again.
   python costumes.py     (or: blender -b -P costumes.py)"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import parts
from kit import clear, export_json

clear()
HALL, tmp = os.path.join(HERE, '..', 'models', 'hall.json'), os.path.join(HERE, 'out', '_costumes.json')
print(export_json(tmp, parts.costumes(parts.paints()), unit=1000, small=True))
hall, new = json.load(open(HALL)), json.load(open(tmp))
os.remove(tmp)
assert hall['unit'] == new['unit'] and all(m in hall['mats'] for p in new['parts'].values() for m in p['mats'])
hall['parts'].update(new['parts'])
json.dump(hall, open(HALL, 'w'), separators=(',', ':'))
