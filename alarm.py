import pygame
from pathlib import Path

alarm_playing = False
sound_ready = False


def initialize_alarm():
    global sound_ready

    try:
        if not pygame.mixer.get_init():
            pygame.mixer.init()

        sound_ready = True
        return True

    except Exception as error:
        print("Audio initialization failed:", error)
        sound_ready = False
        return False


def play_alarm():
    global alarm_playing

    if alarm_playing:
        return

    try:
        if not sound_ready and not initialize_alarm():
            return

        alarm_path = Path("assets/alarm.mp3")

        if not alarm_path.exists():
            print("Alarm file not found:", alarm_path)
            return

        pygame.mixer.music.load(str(alarm_path))
        pygame.mixer.music.play(-1)

        alarm_playing = True

    except Exception as error:
        print("Alarm error:", error)
        alarm_playing = False


def stop_alarm():
    global alarm_playing

    try:
        if pygame.mixer.get_init():
            pygame.mixer.music.stop()
    except Exception as error:
        print("Alarm stop error:", error)

    alarm_playing = False