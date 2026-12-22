"""Shared extents for the horizon pipeline (local metres, x = E - 2538250, z = 1151750 - N)."""
# Context ring: swissALTI3D (10 m) + SWISSIMAGE, square around the core (core = x±1250, z±1500).
RING = dict(x0=-5120, x1=5120, z0=-5120, z1=5120, res=10, n=1025)
# Far backdrop: terrarium DEM resampled to 64 m.
FAR = dict(x0=-65536, x1=65536, z0=-65536, z1=65536, res=64, n=2049)
CORE = dict(x0=-1249, x1=1249, z0=-1499, z1=1499)
LAKE = 372.13
