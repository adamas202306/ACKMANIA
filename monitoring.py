"""ACKMAN Monitoring Node: 3-input live plain-text monitor & exact bypass (non-cache)."""


class AnyType(str):
    def __ne__(self, __value: object) -> bool:
        return False


ANY_TYPE = AnyType("*")


def _to_plain_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "True" if value else "False"
    return str(value)


class ACKMANMonitoringNode:
    """3-input (STRING/INT/FLOAT/BOOLEAN) live plain-text preview & exact bypass node with strict non-cache policy."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "selected_input": ("INT", {"default": 1, "min": 1, "max": 3, "step": 1}),
            },
            "optional": {
                "input_1": (ANY_TYPE,),
                "input_2": (ANY_TYPE,),
                "input_3": (ANY_TYPE,),
            },
        }

    RETURN_TYPES = (ANY_TYPE,)
    RETURN_NAMES = ("output",)
    FUNCTION = "monitor"
    CATEGORY = "ACKMANIA"
    OUTPUT_NODE = True

    @classmethod
    def IS_CHANGED(cls, **kwargs):
        return float("NaN")

    def monitor(self, selected_input=1, input_1=None, input_2=None, input_3=None):
        try:
            idx = int(selected_input)
        except (TypeError, ValueError):
            idx = 1
        idx = max(1, min(3, idx))

        values = (input_1, input_2, input_3)
        selected_value = values[idx - 1]
        preview_text = _to_plain_text(selected_value)

        return {
            "ui": {
                "text": [preview_text],
                "selected": [idx],
            },
            "result": (selected_value,),
        }


NODE_CLASS_MAPPINGS = {
    "ACKMANMonitoringNode": ACKMANMonitoringNode,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "ACKMANMonitoringNode": "ACKMAN Monitoring Node",
}
