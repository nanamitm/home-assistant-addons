"""ARIB のロゴ PNG を、ブラウザが表示できる PNG に直す。

CDT で運ばれるロゴはインデックスカラーの PNG だが、PLTE(パレット)を持たない。
ARIB STD-B21 が定める 128 色の共通パレットを受信機側が当てる決まりだからで、
そのままではブラウザは何も描けない。IDAT には触れず、IHDR の直後にこの
パレットを差し込むだけで通常の PNG になる。

パレットの内容は TVTest の TVTest_Image/Codec_PNG.cpp にある DefaultPalette と
同じ。インデックス 8 が完全な透明で、128 以上は 8 として扱う決まりになっている。
"""

from __future__ import annotations

import struct
import zlib

PNG_SIGNATURE = bytes((0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))

# (R, G, B, A)
ARIB_PALETTE: tuple[tuple[int, int, int, int], ...] = (
    (0, 0, 0, 255), (255, 0, 0, 255), (0, 255, 0, 255), (255, 255, 0, 255),
    (0, 0, 255, 255), (255, 0, 255, 255), (0, 255, 255, 255), (255, 255, 255, 255),
    (0, 0, 0, 0), (170, 0, 0, 255), (0, 170, 0, 255), (170, 170, 0, 255),
    (0, 0, 170, 255), (170, 0, 170, 255), (0, 170, 170, 255), (170, 170, 170, 255),
    (0, 0, 85, 255), (0, 85, 0, 255), (0, 85, 85, 255), (0, 85, 170, 255),
    (0, 85, 255, 255), (0, 170, 85, 255), (0, 170, 255, 255), (0, 255, 85, 255),
    (0, 255, 170, 255), (85, 0, 0, 255), (85, 0, 85, 255), (85, 0, 170, 255),
    (85, 0, 255, 255), (85, 85, 0, 255), (85, 85, 85, 255), (85, 85, 170, 255),
    (85, 85, 255, 255), (85, 170, 0, 255), (85, 170, 85, 255), (85, 170, 170, 255),
    (85, 170, 255, 255), (85, 255, 0, 255), (85, 255, 85, 255), (85, 255, 170, 255),
    (85, 255, 255, 255), (170, 0, 85, 255), (170, 0, 255, 255), (170, 85, 0, 255),
    (170, 85, 85, 255), (170, 85, 170, 255), (170, 85, 255, 255), (170, 170, 85, 255),
    (170, 170, 255, 255), (170, 255, 0, 255), (170, 255, 85, 255), (170, 255, 170, 255),
    (170, 255, 255, 255), (255, 0, 85, 255), (255, 0, 170, 255), (255, 85, 0, 255),
    (255, 85, 85, 255), (255, 85, 170, 255), (255, 85, 255, 255), (255, 170, 0, 255),
    (255, 170, 85, 255), (255, 170, 170, 255), (255, 170, 255, 255), (255, 255, 85, 255),
    (255, 255, 170, 255), (0, 0, 0, 128), (255, 0, 0, 128), (0, 255, 0, 128),
    (255, 255, 0, 128), (0, 0, 255, 128), (255, 0, 255, 128), (0, 255, 255, 128),
    (255, 255, 255, 128), (170, 0, 0, 128), (0, 170, 0, 128), (170, 170, 0, 128),
    (0, 0, 170, 128), (170, 0, 170, 128), (0, 170, 170, 128), (170, 170, 170, 128),
    (0, 0, 85, 128), (0, 85, 0, 128), (0, 85, 85, 128), (0, 85, 170, 128),
    (0, 85, 255, 128), (0, 170, 85, 128), (0, 170, 255, 128), (0, 255, 85, 128),
    (0, 255, 170, 128), (85, 0, 0, 128), (85, 0, 85, 128), (85, 0, 170, 128),
    (85, 0, 255, 128), (85, 85, 0, 128), (85, 85, 85, 128), (85, 85, 170, 128),
    (85, 85, 255, 128), (85, 170, 0, 128), (85, 170, 85, 128), (85, 170, 170, 128),
    (85, 170, 255, 128), (85, 255, 0, 128), (85, 255, 85, 128), (85, 255, 170, 128),
    (85, 255, 255, 128), (170, 0, 85, 128), (170, 0, 255, 128), (170, 85, 0, 128),
    (170, 85, 85, 128), (170, 85, 170, 128), (170, 85, 255, 128), (170, 170, 85, 128),
    (170, 170, 255, 128), (170, 255, 0, 128), (170, 255, 85, 128), (170, 255, 170, 128),
    (170, 255, 255, 128), (255, 0, 85, 128), (255, 0, 170, 128), (255, 85, 0, 128),
    (255, 85, 85, 128), (255, 85, 170, 128), (255, 85, 255, 128), (255, 170, 0, 128),
    (255, 170, 85, 128), (255, 170, 170, 128), (255, 170, 255, 128), (255, 255, 85, 128),
)

COLOR_TYPE_INDEXED = 3
IHDR_LENGTH = 13
# IHDR の本体は 幅4 + 高さ4 の次がビット深度(1)、その次がカラータイプ(1)。
IHDR_BIT_DEPTH_OFFSET = 8
IHDR_COLOR_TYPE_OFFSET = 9


class AribPngError(ValueError):
    """ロゴが PNG として読めない"""


def _chunk(kind: bytes, body: bytes) -> bytes:
    return (
        struct.pack(">I", len(body))
        + kind
        + body
        + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)
    )


def _palette_chunks_for_depth(bit_depth: int) -> tuple[bytes, bytes]:
    if bit_depth not in (1, 2, 4, 8):
        raise AribPngError(f"インデックスカラーで未対応のビット深度です: {bit_depth}")
    max_entries = 1 << bit_depth
    if max_entries <= len(ARIB_PALETTE):
        entries = ARIB_PALETTE[:max_entries]
    else:
        # ARIB STD-B21: インデックス 128 以上は 8 (完全透明) として扱う
        entries = ARIB_PALETTE + (ARIB_PALETTE[8],) * (max_entries - len(ARIB_PALETTE))
    plte = _chunk(b"PLTE", bytes(v for r, g, b, _a in entries for v in (r, g, b)))
    trns = _chunk(b"tRNS", bytes(a for _r, _g, _b, a in entries))
    return plte, trns


_PALETTE_CHUNKS: dict[int, tuple[bytes, bytes]] = {
    depth: _palette_chunks_for_depth(depth) for depth in (1, 2, 4, 8)
}


def to_browser_png(data: bytes) -> bytes:
    """ARIB のロゴ PNG にパレットを補って返す。

    既にパレットを持つものや、インデックスカラーでないものはそのまま返す。
    """
    if not data.startswith(PNG_SIGNATURE):
        raise AribPngError("PNG ではありません")

    offset = 8
    parts: list[bytes] = [data[:8]]
    inserted = False

    while offset + 12 <= len(data):
        (length,) = struct.unpack_from(">I", data, offset)
        kind = data[offset + 4:offset + 8]
        end = offset + 12 + length
        if end > len(data):
            raise AribPngError("チャンクが途中で切れています")
        if kind in (b"PLTE", b"tRNS"):
            return data
        parts.append(data[offset:end])
        if kind == b"IHDR":
            if inserted:
                raise AribPngError("IHDR が重複しています")
            if length != IHDR_LENGTH:
                raise AribPngError("IHDR の長さが不正です")
            if data[offset + 8 + IHDR_COLOR_TYPE_OFFSET] != COLOR_TYPE_INDEXED:
                return data
            bit_depth = data[offset + 8 + IHDR_BIT_DEPTH_OFFSET]
            if bit_depth not in _PALETTE_CHUNKS:
                raise AribPngError(f"インデックスカラーで未対応のビット深度です: {bit_depth}")
            plte, trns = _PALETTE_CHUNKS[bit_depth]
            parts.append(plte)
            parts.append(trns)
            inserted = True
        offset = end

    if offset != len(data):
        raise AribPngError("末尾に不完全なチャンクがあります")
    if not inserted:
        raise AribPngError("IHDR がありません")
    return b"".join(parts)
