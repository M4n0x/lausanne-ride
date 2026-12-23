"""Which avatars and clips the game uses, and what is specific to each. Read by build.py and masks.py."""

# cls = skeleton (f, m: all adults share one; cf, cm: the children)
# skin: tolerance of the skin test; top_lum / bottom_lum: keep the mask to cloth of this brightness (a white shirt under a jacket)
# top_albedo / bottom_albedo: mean linear albedo of the garment where the texture's own is wrong (near-black cloth); skin_gain likewise
# top_chroma: keep the mask to one cloth colour (not the white sleeves); mute: neon cords and prints become grey, or everybody knows the jacket
# tops / trousers: palettes in src/world/people/looks.js
AVATARS = {
    'Female_Adult_01': dict(cls='f', bottom_albedo=0.085),
    'Female_Adult_02': dict(cls='f', bottom_albedo=0.05),
    'Female_Adult_05': dict(cls='f', bottom_albedo=0.075),
    'Female_Adult_08': dict(cls='f', bottom_albedo=0.075),
    'Female_Adult_12': dict(cls='f', skin=0.085, mute=True, top_albedo=0.03, bottom_albedo=0.055),
    'Female_Adult_13': dict(cls='f', top_albedo=0.05, bottom_albedo=0.06),
    'Female_Adult_17': dict(cls='f', bottom_albedo=0.22),
    'Female_Party_02': dict(cls='f', top_albedo=0.04, bottom_albedo=0.025),
    'Male_Adult_01': dict(cls='m'),
    'Male_Adult_03': dict(cls='m', bottom_albedo=0.03),
    'Male_Adult_06': dict(cls='m', bottom_albedo=0.045),
    'Male_Adult_08': dict(cls='m', bottom_albedo=0.035),
    'Male_Adult_09': dict(cls='m', top_albedo=0.03),
    'Male_Adult_12': dict(cls='m', top_lum=(0, 0.2), skin_gain=1.2),
    'Male_Adult_14': dict(cls='m'),
    'Male_Adult_16': dict(cls='m'),
    'Business_Male_06': dict(cls='m', bottom_albedo=0.025),
    'Female_Child_01': dict(cls='cf', bottom_albedo=0.2, top_chroma=(0.57, 0.0, 0.43, 0.3)),
    'Male_Child_01': dict(cls='cm'),
}

# name in the game, library clip (f_/m_ prefix added; per sex where they differ), frames kept, seconds of the loop (crowd.js plays them at this rate)
CLIPS = [
    # three walks, chosen by the walker's speed: natural at 1.3-1.4, 1.2-1.35 and 0.9-1.0 m/s
    dict(name='walk', kind='walk', src=dict(f='walk_neutral_02', m='walk_neutral'), frames=32),
    dict(name='walk2', kind='walk', src=dict(f='walk_neutral_01', m='walk_neutral_02'), frames=32),
    dict(name='stroll', kind='walk', src=dict(f='walk_stroll_01', m='walk_neutral_01'), frames=32),
    dict(name='idle', kind='stand', src='idle_neutral_01', frames=72, seconds=9),
    dict(name='phone', kind='stand', src='cell_phone_textmessage', frames=60, seconds=10),
    dict(name='chat', kind='stand', src='gestic_talk_neutral_01', frames=64, seconds=6.5),
    dict(name='listen', kind='stand', src='gestic_listen_neutral_01', frames=48, seconds=6.5),
    dict(name='sit', kind='sit', src='sit_chair_idle_neutral_01', frames=64, seconds=8),
    dict(name='sitTable', kind='sit', src='sit_table_idle_neutral_01', frames=56, seconds=7),
]
