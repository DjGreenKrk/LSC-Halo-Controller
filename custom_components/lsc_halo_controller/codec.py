"""DP61 encoder for experimentally confirmed single-segment HSV packets."""
import base64
import struct

def encode_segment(segment: int, hue: int, saturation: int, value: int) -> str:
    """Encode segment (1..12), hue (0..360), saturation/value (0..1000)."""
    if not 1 <= segment <= 12:
        raise ValueError("segment must be between 1 and 12")
    if not 0 <= hue <= 360 or not 0 <= saturation <= 1000 or not 0 <= value <= 1000:
        raise ValueError("HSV out of range")
    raw = bytes.fromhex("0001000c01") + struct.pack(">HHHBB", hue, saturation, value, 0x81, segment)
    return base64.b64encode(raw).decode("ascii")
