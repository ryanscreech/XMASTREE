from star_rise import COLORS, SECONDS, STAGES, State, between, ease, rush, scene

NAME = 'Star Rise - Whole Wake-Up'
DESCRIPTION = 'All six stages squeezed into 20 seconds, to preview the order. Not for the tree.'
SEQUENCE = 'Star Rise'
PREVIEW_ONLY = True


def state(t):
    if t < .5:
        now = between(3 * max(0, t - .06) / .44)
        return now._replace(rate=min(1, 2.5 * now.rate))
    now = rush((t - .5) / .42, STAGES[3]._replace(rate=2.5 * STAGES[3].rate))
    back = ease((t - .90) / .10)  # settle to dark so the loop joins
    return State(*(a + (b - a) * back for a, b in zip(now[:9], STAGES[0][:9])), now.surge, now.lift)


pattern = scene(state, swells=4)
