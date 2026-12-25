package talk;

import org.graalvm.webimage.api.JS;
import org.graalvm.webimage.api.JSObject;

/**
 * The web page that hosts the machine. Arrays cannot cross to JavaScript yet, so blocks of data travel as text.
 */
final class Page {

    /** What the page calls to give an order. The arguments wait in the page, because only objects cross. */
    @FunctionalInterface
    interface Order {
        void run(JSObject ignored);
    }

    private Page() {
    }

    @JS.Coerce
    @JS("globalThis.machinePage.ready(order);")
    static native void ready(Order order);

    @JS.Coerce
    @JS("return globalThis.machinePage.order[index];")
    static native int argument(int index);

    @JS.Coerce
    @JS("return globalThis.machinePage.cartridge[index];")
    static native int cartridgeByte(int index);

    @JS.Coerce
    @JS("globalThis.machinePage.state[index] = value;")
    static native void state(int index, double value);

    @JS.Coerce
    @JS("globalThis.machinePage.colors[index] = rgb;")
    static native void color(int index, int rgb);

    @JS.Coerce
    @JS("globalThis.machinePage.text = text;")
    static native void text(String text);

    @JS.Coerce
    @JS("globalThis.machinePage.rows(rows);")
    static native void rows(String rows);

    @JS.Coerce
    @JS("globalThis.machinePage.sound(samples);")
    static native void sound(String samples);

    @JS.Coerce
    @JS("globalThis.machinePage.memory(bytes);")
    static native void memory(String bytes);
}
