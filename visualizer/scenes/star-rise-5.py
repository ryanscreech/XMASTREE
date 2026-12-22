from star_rise import COLORS, SECONDS, STAGES, rush, scene

NAME = 'Star Rise 5 - Crescendo'
DESCRIPTION = 'Wake-up stage 5 of 6. Light rushes up the tree, meets the star and bursts. Plays once.'
SEQUENCE = 'Star Rise'
STAGE = 5
ONE_SHOT = True

# Opens like stage 4 and ends exactly like stage 6, so switch to stage 6 as the loop ends.
pattern = scene(lambda t: rush(min(1, t / .92), STAGES[3]))
