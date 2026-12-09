import math

BASE_CREDITS_PER_MIN = 10
ABR_CREDITS_PER_MIN = 8
EXTRA_AUDIO_CREDITS_PER_MIN = 2
ENCRYPT_SPRITES_CREDITS_PER_MIN = 3
MIN_JOB_CREDITS = 20
FREE_TEST_MAX_DURATION_SEC = 60.0
SIGNUP_BONUS_CREDITS = 50


def calculate_credits_per_min(
    abr: bool = False,
    extra_audio_tracks: int = 0,
    encrypt_and_sprites: bool = False,
) -> int:
    """Returns total credits per minute for the selected processing modules."""
    extra = max(0, extra_audio_tracks)
    return (
        BASE_CREDITS_PER_MIN
        + (ABR_CREDITS_PER_MIN if abr else 0)
        + (extra * EXTRA_AUDIO_CREDITS_PER_MIN)
        + (ENCRYPT_SPRITES_CREDITS_PER_MIN if encrypt_and_sprites else 0)
    )


def estimate_job_credits(
    duration_sec: float,
    abr: bool = False,
    extra_audio_tracks: int = 0,
    encrypt_and_sprites: bool = False,
    is_free_test: bool = False,
) -> int:
    """Calculates job credit cost with a 20-credit minimum (or 0 for eligible 1-min free test)."""
    if is_free_test:
        if duration_sec > FREE_TEST_MAX_DURATION_SEC:
            raise ValueError("Free 1-minute test is limited to videos up to 60 seconds.")
        return 0

    minutes = max(0.0, duration_sec) / 60.0
    rate = calculate_credits_per_min(abr=abr, extra_audio_tracks=extra_audio_tracks, encrypt_and_sprites=encrypt_and_sprites)
    return max(MIN_JOB_CREDITS, int(math.ceil(minutes * rate)))
