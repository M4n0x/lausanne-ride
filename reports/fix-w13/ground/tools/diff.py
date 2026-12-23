"""Diff actionable clusters of two robot runs: diff.py a/stuck.json b/stuck.json"""
import json, sys, math
def load(p):
    return [c for c in json.load(open(p))['clusters'] if c.get('actionable')]
A, B = load(sys.argv[1]), load(sys.argv[2])
def near(c, L):
    return any(o['cat'] == c['cat'] and math.hypot(o['x'] - c['x'], o['z'] - c['z']) < 6 for o in L)
fmt = lambda c: f"{c['cat']:11} {c['owner']:9} ({c['x']:7.1f},{c['z']:7.1f}) y{c['y']:6.1f} {c['blocker'].get('type')} {c['blocker'].get('height', c['blocker'].get('kind', ''))} " + ';'.join(f"{w['id']}:{w['kind']}:{(w.get('name') or '')[:16]}" for w in c['ways'])
print('GONE:'); [print('  ', fmt(c)) for c in A if not near(c, B)]
print('NEW:'); [print('  ', fmt(c)) for c in B if not near(c, A)]
print('KEPT:'); [print('  ', fmt(c)) for c in B if near(c, A)]
