"""ACKMAN unified custom nodes for ComfyUI"""
from . import camera
from . import assets
from . import translate_text
from . import text_box
from . import monitoring

WEB_DIRECTORY = "./web"
NODE_CLASS_MAPPINGS = {}
NODE_DISPLAY_NAME_MAPPINGS = {}
for module in (camera, assets, translate_text, text_box, monitoring):
    overlap = NODE_CLASS_MAPPINGS.keys() & module.NODE_CLASS_MAPPINGS.keys()
    if overlap:
        raise RuntimeError(f"ACKMANIA duplicate node IDs: {sorted(overlap)}")
    NODE_CLASS_MAPPINGS.update(module.NODE_CLASS_MAPPINGS)
    NODE_DISPLAY_NAME_MAPPINGS.update(module.NODE_DISPLAY_NAME_MAPPINGS)

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
