package talk;

import dev.omatheusmesmo.selfmat.nes.emulator.core.Nes;
import dev.omatheusmesmo.selfmat.nes.emulator.core.cpu.CpuProbe;
import dev.omatheusmesmo.selfmat.nes.emulator.core.cpu.opcode.Opcodes;
import dev.omatheusmesmo.selfmat.nes.emulator.core.input.Button;
import dev.omatheusmesmo.selfmat.nes.emulator.core.ppu.ColorProbe;
import dev.omatheusmesmo.selfmat.nes.emulator.core.rom.Cartridge;
import dev.omatheusmesmo.selfmat.nes.emulator.core.rom.NESFileHeader;
import dev.omatheusmesmo.selfmat.nes.emulator.core.rom.mappers.Mapper;
import dev.omatheusmesmo.selfmat.nes.emulator.core.rom.mappers.NRomMapper;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * The computer inside the slides: the emulator of the talk, compiled to WebAssembly and driven by the page.
 */
public final class Machine {

    private static final int INSERT_CARTRIDGE = 0;
    private static final int HEADER_SIZE = 16;
    private static final int PRG_SIZE = 0x4000;
    private static final int CHR_SIZE = 0x2000;
    private static final int RAM_SIZE = 0x800;
    private static final int CYCLES_PER_FRAME = 29_781;
    private static final int WIDTH = 256;
    private static final int HEIGHT = 240;
    private static final int COLORS = 64;
    /** Where the game keeps what it knows, such as the height of the chick. */
    private static final int VARIABLES_START = 0x10;
    private static final int VARIABLES = 16;

    private static final int SHOW_PICTURE = 1;
    private static final int PLAY_SOUND = 2;
    private static final int SHOW_MEMORY = 4;

    /** Samples are packed in 14 bits so that every character of the text is valid. */
    private static final int SAMPLE_OFFSET = 0x2000;

    private final byte[] program = new byte[PRG_SIZE];
    private final byte[] patterns = new byte[CHR_SIZE];
    private final int[] shown = new int[WIDTH * HEIGHT];
    private final short[] samples = new short[4410];
    private final StringBuilder text = new StringBuilder();
    private Nes nes;
    private CpuProbe cpu;
    private boolean crashed;

    public static void main(String[] args) {
        Machine machine = new Machine();
        Page.ready(ignored -> machine.obey(Page.argument(0), Page.argument(1), Page.argument(2)));
    }

    /**
     * A byte changed by the audience may be an instruction that does not exist. The machine then stops,
     * like the real one, until a new cartridge is inserted.
     */
    private void obey(int order, int a, int b) {
        if (crashed && order != INSERT_CARTRIDGE) {
            return;
        }
        try {
            execute(order, a, b);
        } catch (IllegalStateException failure) {
            crashed = true;
            Page.text(failure.getMessage());
        }
        publishState();
    }

    private void execute(int order, int a, int b) {
        switch (order) {
            case INSERT_CARTRIDGE -> insertCartridge();
            case 1 -> runFrames(a, b);
            case 2 -> press(a);
            case 3 -> runInstructions(a);
            case 4 -> runDots(a);
            case 5 -> nes.bus().write(a, (byte) b);
            case 6 -> program[a & PRG_SIZE - 1] = (byte) b;
            case 7 -> followPress(a, b);
            case 8 -> powerOn();
            case 9 -> runTo(a);
            case 10 -> Page.text(Opcodes.getInstructionMetadata(a).mnemonic().name());
            default -> throw new IllegalArgumentException("Unknown order: " + order);
        }
    }

    private void insertCartridge() {
        for (int i = 0; i < PRG_SIZE; i++) {
            program[i] = (byte) Page.cartridgeByte(HEADER_SIZE + i);
        }
        for (int i = 0; i < CHR_SIZE; i++) {
            patterns[i] = (byte) Page.cartridgeByte(HEADER_SIZE + PRG_SIZE + i);
        }
        for (int color = 0; color < COLORS; color++) {
            Page.color(color, ColorProbe.rgb(color));
        }
        powerOn();
    }

    private void powerOn() {
        crashed = false;
        List<Byte> header = new ArrayList<>();
        for (int i = 0; i < HEADER_SIZE; i++) {
            header.add((byte) Page.cartridgeByte(i));
        }
        Mapper mapper = new NRomMapper(0, PRG_SIZE, CHR_SIZE, true);
        mapper.loadRomData(program, patterns);
        nes = new Nes(new Cartridge(new NESFileHeader(header), program, patterns, null, mapper));
        cpu = new CpuProbe(nes.cpu());
        Arrays.fill(shown, -1);
    }

    private void runFrames(int count, int outputs) {
        for (int i = 0; i < count; i++) {
            nes.runFrame();
        }
        publish(outputs);
    }

    private void press(int buttons) {
        for (Button button : Button.values()) {
            nes.controller1().setPressed(button, (buttons >> button.ordinal() & 1) != 0);
        }
    }

    /**
     * An instruction has finished when the program counter moves. One that jumps to itself never moves it,
     * so each instruction gets the time of one frame at most.
     */
    private void runInstructions(int count) {
        for (int i = 0; i < count; i++) {
            int before = cpu.programCounter();
            long limit = nes.cpuCycles() + CYCLES_PER_FRAME;
            while (cpu.programCounter() == before && nes.cpuCycles() < limit) {
                nes.clock();
            }
        }
        publish(SHOW_PICTURE | PLAY_SOUND | SHOW_MEMORY);
    }

    /**
     * Skips to an instruction, giving up after a second of game.
     */
    private void runTo(int address) {
        long limit = nes.ppu().frameCount() + 60;
        while (cpu.programCounter() != address && nes.ppu().frameCount() < limit) {
            nes.clock();
        }
        publish(SHOW_PICTURE | PLAY_SOUND | SHOW_MEMORY);
    }

    private void runDots(int count) {
        for (int i = 0; i < count; i++) {
            nes.clock();
        }
        publish(SHOW_PICTURE | PLAY_SOUND);
    }

    /**
     * Presses A in the middle of a frame and notes when each part of the machine feels it, in dots of the video chip.
     * @param buttonRead The address of the instruction that reads one button.
     * @param heartbeat The address of the code that runs when a frame ends.
     */
    private void followPress(int buttonRead, int heartbeat) {
        nes.runFrame();
        runToScanline(100);
        int height = ram(0x11);
        int left = ram(0x10);
        int[] before = nes.ppu().frameBuffer().clone();
        int list = ram(0x200);
        long start = nes.masterClock();
        press(1);

        long read = 0;
        long moved = 0;
        long listed = 0;
        long copied = 0;
        long lit = 0;
        while (lit == 0 && nes.masterClock() - start < 400_000) {
            nes.clock();
            long now = nes.masterClock() - start;
            int address = cpu.programCounter();
            if (read == 0 && address == buttonRead) {
                read = now;
            }
            if (moved == 0 && ram(0x11) != height) {
                moved = now;
            }
            if (moved != 0 && listed == 0 && ram(0x200) != list) {
                listed = now;
            }
            if (listed != 0 && copied == 0 && address == heartbeat) {
                copied = now;
            }
            if (copied != 0 && chickMoved(before, left)) {
                lit = now;
            }
        }
        long[] moments = {read, moved, listed, copied, lit};
        for (int i = 0; i < moments.length; i++) {
            Page.state(16 + i, moments[i]);
        }
        press(0);
        publish(SHOW_PICTURE | PLAY_SOUND | SHOW_MEMORY);
    }

    private void runToScanline(int scanline) {
        while (nes.ppu().scanline() != scanline) {
            nes.clock();
        }
    }

    /**
     * Looks only at the dot that was just drawn, when it is in the columns of the chick.
     */
    private boolean chickMoved(int[] before, int left) {
        int x = nes.ppu().dot() - 2;
        int y = nes.ppu().scanline();
        return y < HEIGHT && x >= left && x < left + 16
                && nes.ppu().frameBuffer()[y * WIDTH + x] != before[y * WIDTH + x];
    }

    private int ram(int address) {
        return nes.bus().read(address) & 0xFF;
    }

    private void publish(int outputs) {
        if ((outputs & SHOW_PICTURE) != 0) {
            publishPicture();
        }
        int count = nes.apu().drainSamples(samples);
        if ((outputs & PLAY_SOUND) != 0) {
            publishSound(count);
        }
        if ((outputs & SHOW_MEMORY) != 0) {
            publishMemory();
        }
    }

    /**
     * Sends only the rows that changed: the number of the row, and then two dots in each character.
     */
    private void publishPicture() {
        int[] picture = nes.ppu().frameBuffer();
        text.setLength(0);
        for (int y = 0; y < HEIGHT; y++) {
            int start = y * WIDTH;
            if (Arrays.equals(picture, start, start + WIDTH, shown, start, start + WIDTH)) {
                continue;
            }
            System.arraycopy(picture, start, shown, start, WIDTH);
            text.append((char) y);
            for (int x = 0; x < WIDTH; x += 2) {
                text.append((char) (Colors.index(picture[start + x]) | Colors.index(picture[start + x + 1]) << 6));
            }
        }
        Page.rows(text.toString());
    }

    private void publishSound(int count) {
        text.setLength(0);
        for (int i = 0; i < count; i++) {
            text.append((char) ((samples[i] >> 2) + SAMPLE_OFFSET));
        }
        Page.sound(text.toString());
    }

    private void publishMemory() {
        text.setLength(0);
        for (int address = 0; address < RAM_SIZE; address++) {
            text.append((char) ram(address));
        }
        Page.memory(text.toString());
    }

    private void publishState() {
        double[] values = {cpu.programCounter(), cpu.accumulator(), cpu.indexX(), cpu.indexY(), cpu.stackPointer(),
                cpu.flags(), nes.ppu().scanline(), nes.ppu().dot(), nes.cpuCycles(), nes.ppu().frameCount(),
                crashed ? 1 : 0};
        for (int i = 0; i < values.length; i++) {
            Page.state(i, values[i]);
        }
        for (int i = 0; i < VARIABLES; i++) {
            Page.state(32 + i, ram(VARIABLES_START + i));
        }
    }

    /**
     * Turns the colors of the picture back into the 64 numbers that the console uses.
     */
    private static final class Colors {

        private static final int CACHE_SIZE = 4096;
        private static final int[] KNOWN = new int[CACHE_SIZE];
        private static final byte[] NUMBERS = new byte[CACHE_SIZE];

        static {
            Arrays.fill(KNOWN, -1);
            for (int color = 0; color < COLORS; color++) {
                int slot = slot(ColorProbe.rgb(color));
                KNOWN[slot] = ColorProbe.rgb(color);
                NUMBERS[slot] = (byte) color;
            }
        }

        static int index(int rgb) {
            return NUMBERS[slot(rgb)];
        }

        private static int slot(int rgb) {
            int slot = (rgb * 0x9E3779B1) >>> 20;
            while (KNOWN[slot] != -1 && KNOWN[slot] != rgb) {
                slot = slot + 1 & CACHE_SIZE - 1;
            }
            return slot;
        }
    }
}
