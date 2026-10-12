import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "custom_components" / "lsc_halo_controller"))
from codec import encode_segment

def test_captured_packets():
    assert encode_segment(6, 1, 1000, 1000) == "AAEADAEAAQPoA+iBBg=="
    assert encode_segment(7, 1, 1000, 1000) == "AAEADAEAAQPoA+iBBw=="
    assert encode_segment(1, 1, 0, 1000) == "AAEADAEAAQAAA+iBAQ=="

@pytest.mark.parametrize("args", [(0,1,0,1000),(13,1,0,1000),(1,361,0,1000),(1,1,1001,1000),(1,1,0,-1)])
def test_invalid_values(args):
    with pytest.raises(ValueError):
        encode_segment(*args)
