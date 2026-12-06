"""ACKMAN Text Box v1.0 - Prompt Muxing: 
   5 structured inputs + 4-step shot slider + 2-step focus slider."""

import logging

LOGGER = logging.getLogger(__name__)

SHOT_MODES = ["normal", "closeup", "fullbody", "widescene"]
FOCUS_MODES = ["subject", "atmosphere"]

SHOT_DIRECTIVES = {
    "closeup": (
        "An extreme close-up portrait framing only the face, eyes, and upper shoulders "
        "in tight detail with an 85mm lens and shallow depth of field."
    ),
    "fullbody": (
        "A full-body shot capturing the entire figure from head to toe, "
        "clearly showing footwear and feet standing in contact with the ground."
    ),
    "widescene": (
        "An expansive wide establishing shot emphasizing the vast surrounding environment "
        "and spatial architecture, with the subject appearing small in the distance."
    ),
}


def _clean(val):
    return val.strip() if isinstance(val, str) and val.strip() else ""


def compose_prompt(
    shot_mode="normal",
    focus_mode="subject",
    text="",
    appearance="",
    action="",
    emotion="",
    scene="",
    camera="",
):
    subj = _clean(text)
    app = _clean(appearance)
    act = _clean(action)
    emo = _clean(emotion)
    scn = _clean(scene)
    cam = _clean(camera)

    if shot_mode == "closeup":
        parts = [SHOT_DIRECTIVES["closeup"], subj, emo, cam, scn]
    elif shot_mode == "fullbody":
        parts = [SHOT_DIRECTIVES["fullbody"], subj, app, act, emo, cam, scn]
    elif shot_mode == "widescene":
        parts = [SHOT_DIRECTIVES["widescene"], cam, scn, subj, act]
    else:
        if focus_mode == "atmosphere":
            parts = [cam, scn, subj, app, act, emo]
        else:
            parts = [subj, app, act, emo, cam, scn]

    return " ".join(p for p in parts if p)


class AckmanTextBox:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "shot_mode": (SHOT_MODES, {"default": "normal"}),
                "focus_mode": (FOCUS_MODES, {"default": "subject"}),
                "text": ("STRING", {"default": "", "multiline": True}),
            },
            "optional": {
                "appearance": ("STRING", {"forceInput": True}),
                "action": ("STRING", {"forceInput": True}),
                "emotion": ("STRING", {"forceInput": True}),
                "scene": ("STRING", {"forceInput": True}),
                "camera": ("STRING", {"forceInput": True}),
            },
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("text",)
    FUNCTION = "run"
    CATEGORY = "ACKMANIA"

    def run(
        self,
        shot_mode,
        focus_mode,
        text,
        appearance="",
        action="",
        emotion="",
        scene="",
        camera="",
    ):
        result = compose_prompt(
            shot_mode=shot_mode,
            focus_mode=focus_mode,
            text=text,
            appearance=appearance,
            action=action,
            emotion=emotion,
            scene=scene,
            camera=camera,
        )
        LOGGER.info(
            "[ACKMAN Text Box] shot=%s focus=%s subj_len=%d out_len=%d",
            shot_mode,
            focus_mode,
            len(_clean(text)),
            len(result),
        )
        return (result,)


NODE_CLASS_MAPPINGS = {
    "ACKMANTextBox": AckmanTextBox,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "ACKMANTextBox": "ACKMAN Text Box",
}
