package dev.omatheusmesmo.selfmat.nes.emulator.core.ppu;

/**
 * Lets the slides use the color table of the emulator.
 */
public final class ColorProbe {

    private ColorProbe() {
    }

    /** @return The color as 0xRRGGBB, without any emphasis. */
    public static int rgb(int color) {
        return NesPalette.rgb(color, 0);
    }
}
