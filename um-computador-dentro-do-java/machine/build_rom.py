"""Monta o cartucho piu.nes a partir de piu.asm e gera piu.json, a listagem que os slides mostram.

Um montador de 6502 em duas passadas, só com o que o jogo usa. Uso: python3 build_rom.py <pasta de saída>
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
BASE = 0xC000
PRG_SIZE = 0x4000

OPCODES = {
    "adc": dict(imm=0x69, zp=0x65), "and": dict(imm=0x29), "asl": dict(acc=0x0A), "bcc": dict(rel=0x90),
    "bcs": dict(rel=0xB0), "beq": dict(rel=0xF0), "bit": dict(zp=0x24, abs=0x2C), "bmi": dict(rel=0x30),
    "bne": dict(rel=0xD0), "bpl": dict(rel=0x10), "bvc": dict(rel=0x50), "clc": dict(imp=0x18),
    "cld": dict(imp=0xD8), "cmp": dict(imm=0xC9, zp=0xC5), "cpx": dict(imm=0xE0), "dec": dict(zp=0xC6),
    "dex": dict(imp=0xCA), "eor": dict(imm=0x49), "inc": dict(zp=0xE6), "inx": dict(imp=0xE8), "iny": dict(imp=0xC8),
    "jmp": dict(abs=0x4C), "jsr": dict(abs=0x20), "lda": dict(imm=0xA9, zp=0xA5, abs=0xAD, absx=0xBD, absy=0xB9),
    "ldx": dict(imm=0xA2, zp=0xA6), "ldy": dict(imm=0xA0, zp=0xA4), "lsr": dict(acc=0x4A), "ora": dict(imm=0x09),
    "pha": dict(imp=0x48), "pla": dict(imp=0x68), "rol": dict(zp=0x26), "rti": dict(imp=0x40), "rts": dict(imp=0x60),
    "sbc": dict(imm=0xE9, zp=0xE5), "sec": dict(imp=0x38), "sei": dict(imp=0x78),
    "sta": dict(zp=0x85, abs=0x8D, absx=0x9D, absy=0x99), "stx": dict(zp=0x86, abs=0x8E), "sty": dict(zp=0x84),
    "tax": dict(imp=0xAA), "tay": dict(imp=0xA8), "txa": dict(imp=0x8A), "txs": dict(imp=0x9A), "tya": dict(imp=0x98),
}
SIZE = dict(imp=1, acc=1, imm=2, zp=2, rel=2, abs=3, absx=3, absy=3)

NOTES = {name: 12 * octave + i for octave in range(6)
         for i, name in enumerate(f"{n}{octave + 1}" for n in ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"))}


def notes(text):
    return [0 if n == "." else NOTES[n] for n in text.split()]


MELODY = notes("""
    G4 . E4 G4 A4 . G4 .   E4 . D4 E4 C4 . . .    D4 . E4 F4 A4 . G4 .   E4 G4 E4 D4 D4 . . .
    G4 . E4 G4 A4 . C5 .   B4 . A4 B4 G4 . . .    F4 . A4 G4 E4 . C4 .   D4 E4 D4 B3 C4 . . .""")
BASS = notes("""
    C3 . G3 . C3 . G3 .    A2 . E3 . A2 . E3 .    F3 . C4 . F3 . C4 .    G3 . D4 . G2 . B2 .
    C3 . G3 . F3 . C4 .    G3 . D4 . E3 . B3 .    F3 . C4 . C3 . G3 .    G2 . D3 . C3 . . .""")

PALETTE = [0x21, 0x30, 0x31, 0x0F, 0x21, 0x2A, 0x1A, 0x17, 0x21, 0x2B, 0x1B, 0x30, 0x21, 0x28, 0x17, 0x1A,
           0x21, 0x07, 0x38, 0x27, 0x21, 0x07, 0x27, 0x37, 0x21, 0x07, 0x38, 0x27, 0x21, 0x07, 0x38, 0x27]

BODY = """
................
.....oooo.......
...ooyyyyoo.....
..oyyyyyyyyo....
..oyyyyyoyyo....
.oyyyyyyoyyorr..
.oyyyyyyyyyrrrr.
.oyyyyyyyyyorr..
ooyyyyyyyyyo....
oyooyyyyyyyyo...
oyyyooyyyyyyo...
.oyyyyyyyyyyo...
..oyyyyyyyyo....
...oooooooo.....
"""
STANDING = BODY + "....r...r.......\n...rr..rr.......\n"
WALKING = BODY + "...r.....r......\n..rr......rr....\n"
JUMPING = """
.....oooo.......
...ooyyyyoo.....
..oyyyyyyyyo....
oooyyyyyoyyo....
oyyoyyyyoyyorr..
oyyyoyyyyyyrrrr.
.oyyoyyyyyyorr..
.oyyyoyyyyyo....
..ooooyyyyyyo...
..oyyyyyyyyyo...
..oyyyyyyyyyo...
...oyyyyyyyo....
....ooooooo.....
.....r..r.......
....r..r........
................
"""
SEED = """
...oo...
..oyyo..
.oyryyo.
.oyyyyo.
.oyyryo.
.oryyyo.
..oyyo..
...oo...
"""
SPRITE_COLORS = {".": 0, "o": 1, "y": 2, "r": 3}

DIGITS = ["0110 1001 1001 1001 1001 1001 0110", "0010 0110 0010 0010 0010 0010 0111", "0110 1001 0001 0010 0100 1000 1111",
          "1110 0001 0001 0110 0001 0001 1110", "0001 0011 0101 1001 1111 0001 0001", "1111 1000 1110 0001 0001 1001 0110",
          "0110 1000 1000 1110 1001 1001 0110", "1111 0001 0001 0010 0010 0100 0100", "0110 1001 1001 0110 1001 1001 0110",
          "0110 1001 1001 0111 0001 0001 0110"]


def encode(rows, colors):
    values = [[colors[c] for c in row] for row in rows]
    return bytes(sum((v >> plane & 1) << 7 - i for i, v in enumerate(row)) for plane in (0, 1) for row in values)


def sprite(art):
    rows = art.strip("\n").split("\n")
    assert len(rows) == 16 and all(len(r) == 16 for r in rows), [len(r) for r in rows]
    return b"".join(encode([r[x:x + 8] for r in rows[y:y + 8]], SPRITE_COLORS) for y in (0, 8) for x in (0, 8))


def tile(function):
    return encode([[function(x, y) for x in range(8)] for y in range(8)], {i: i for i in range(4)})


def in_ellipse(px, py, shapes):
    return any(((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1 for cx, cy, rx, ry in shapes)


def patterns_and_scenery():
    sprites = bytearray(0x1000)
    art = sprite(STANDING) + sprite(WALKING) + sprite(JUMPING) + encode(SEED.split(), SPRITE_COLORS)
    sprites[:len(art)] = art

    tiles = {bytes(16): 0}
    ordered = [bytes(16)] * 32
    for digit, rows in enumerate(DIGITS):
        cells = [[int(c) for c in row] for row in rows.split()] + [[0] * 4]
        ordered[16 + digit] = tile(lambda x, y: 1 if x < 6 and 1 <= x < 5 and cells[y][x - 1] else 0)

    clouds = [(44, 52, 15, 9), (58, 46, 14, 12), (72, 52, 14, 8), (168, 76, 15, 8), (182, 70, 13, 11), (196, 76, 14, 8),
              (116, 30, 10, 5), (126, 27, 9, 7)]
    hills = [(40, 206, 72, 66), (130, 210, 84, 48), (222, 208, 70, 74)]
    flowers = {(2, 21), (6, 23), (9, 22), (13, 23), (17, 22), (20, 23), (25, 21), (29, 23), (31, 22)}

    def pixel(px, py):
        row, column = py // 8, px // 8
        if row >= 24:
            depth = py - 192
            if depth < 3 + (px * 7 // 3 + px % 3) % 3:
                return 1, 1
            if depth < 9 + (px * 5 % 7) % 3:
                return 1, 2
            return 1, 2 if (px * 13 + py * 29) % 61 == 0 else 3
        if (column, row) in flowers and in_ellipse(px, py, hills):
            x, y = px % 8 - 3, py % 8 - 3
            if abs(x) + abs(y) == 1:
                return 2, 3
            return 2, 1 if x == 0 and y != 0 or x == 0 == y else 2
        if row >= 16 and in_ellipse(px, py, hills):
            edge = not in_ellipse(px, py - 3, hills)
            return 2, 1 if edge or (px * 11 + py * 7) % 53 == 0 else 2
        if row < 16 and in_ellipse(px, py, clouds):
            return 0, 2 if not in_ellipse(px, py + 3, clouds) else 1
        return (0 if row < 16 else 2), 0

    names, attributes = bytearray(960), bytearray(64)
    for row in range(30):
        for column in range(32):
            cells = [[pixel(column * 8 + x, row * 8 + y) for x in range(8)] for y in range(8)]
            palettes = [p for line in cells for p, _ in line]
            chosen = max(set(palettes), key=palettes.count)
            data = encode([[c for _, c in line] for line in cells], {i: i for i in range(4)})
            if data not in tiles:
                tiles[data] = len(ordered)
                ordered.append(data)
            names[row * 32 + column] = tiles[data]
            area = row // 4 * 8 + column // 4
            shift = (row // 2 % 2) * 4 + (column // 2 % 2) * 2
            attributes[area] = attributes[area] & ~(3 << shift) | chosen << shift
    assert len(ordered) <= 256, len(ordered)
    background = b"".join(ordered).ljust(0x1000, b"\0")
    return bytes(sprites) + background, bytes(names + attributes)


def periods():
    values = [round(1789773 / (16 * 440 * 2 ** ((n + 12 - 57) / 12))) - 1 for n in range(72)]
    return [min(v, 0x7FF) for v in values]


def assemble(source, tables):
    symbols, items, address = {}, [], BASE
    comments = {}
    for line in source.split("\n"):
        code, _, comment = line.partition(";")
        code = code.rstrip()
        if not code.strip():
            continue
        if m := re.fullmatch(r"(\w+)\s*=\s*(.+)", code):
            symbols[m[1]] = address + 1 if m[2].startswith("*") else int(m[2].strip("$"), 16)
        elif m := re.fullmatch(r"(\w+):", code):
            symbols[m[1]] = address
        else:
            op, _, operand = code.strip().partition(" ")
            operand = operand.strip()
            if op == ".byte":
                size, mode = len(operand.split(",")), "data"
            else:
                modes = OPCODES[op]
                if operand == "":
                    mode = "imp"
                elif operand == "a":
                    mode = "acc"
                elif operand[0] == "#":
                    mode = "imm"
                elif "rel" in modes:
                    mode = "rel"
                else:
                    name, _, index = operand.partition(",")
                    short = name in symbols and symbols[name] < 0x100
                    mode = "abs" + index if index else "zp" if short and "zp" in modes else "abs"
                assert mode in modes, line
                size = SIZE[mode]
            pt, _, en = comment.partition("|")
            comments[address] = (pt.strip(), en.strip())
            items.append((address, op, operand, mode))
            address += size
    for name, data in tables.items():
        symbols[name] = address
        items.append((address, ".data", data, "data"))
        address += len(data)

    def value(text):
        name, _, plus = text.partition("+")
        base = int(name[1:], 16) if name[0] == "$" else symbols[name]
        return base + int(plus or 0)

    program, listing = bytearray(PRG_SIZE), []
    for address, op, operand, mode in items:
        if op == ".data":
            data = bytes(operand)
        elif mode == "data":
            data = bytes(value(v) for v in operand.split(","))
        else:
            opcode = OPCODES[op][mode]
            target = operand.lstrip("#").partition(",")[0]
            if mode in ("imp", "acc"):
                data = bytes([opcode])
            elif mode == "rel":
                distance = value(target) - address - 2
                assert -128 <= distance < 128, (operand, distance)
                data = bytes([opcode, distance & 0xFF])
            elif SIZE[mode] == 2:
                data = bytes([opcode, value(target)])
            else:
                data = bytes([opcode, value(target) & 0xFF, value(target) >> 8])
            listing.append([address, f"{op.upper()} {operand}".strip(), *comments[address]])
        program[address - BASE:address - BASE + len(data)] = data
    for vector, name in ((0x3FFA, "heartbeat"), (0x3FFC, "reset"), (0x3FFE, "ignore")):
        program[vector:vector + 2] = symbols[name].to_bytes(2, "little")
    return bytes(program), symbols, listing, address - BASE


def main(output):
    patterns, scenery = patterns_and_scenery()
    pitches = periods()
    tables = dict(palette=bytes(PALETTE), melody=bytes(MELODY), bass=bytes(BASS), scenery=scenery,
                  note_low=bytes(p & 0xFF for p in pitches), note_high=bytes(p >> 8 for p in pitches))
    program, symbols, listing, used = assemble((HERE / "piu.asm").read_text(), tables)
    header = b"NES\x1a" + bytes([1, 1, 1, 0]) + bytes(8)
    (output / "piu.nes").write_bytes(header + program + patterns)
    (output / "piu.json").write_text(json.dumps({"symbols": symbols, "listing": listing}, ensure_ascii=False, separators=(",", ":")))
    print(f"piu.nes: {len(listing)} instruções, {used} bytes de programa e tabelas")


main(Path(sys.argv[1]))
