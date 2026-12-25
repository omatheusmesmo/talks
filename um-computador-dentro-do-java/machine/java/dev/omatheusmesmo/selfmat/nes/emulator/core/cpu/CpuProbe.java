package dev.omatheusmesmo.selfmat.nes.emulator.core.cpu;

/**
 * Lets the slides read the registers of the CPU, which the emulator keeps inside its package.
 */
public record CpuProbe(CPU cpu) {

    public int programCounter() {
        return cpu.programCounter;
    }

    public int accumulator() {
        return cpu.accumulator;
    }

    public int indexX() {
        return cpu.indexX;
    }

    public int indexY() {
        return cpu.indexY;
    }

    public int stackPointer() {
        return cpu.stackPointer;
    }

    public int flags() {
        return cpu.statusRegister;
    }
}
