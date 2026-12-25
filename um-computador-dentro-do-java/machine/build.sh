#!/usr/bin/env bash
# Compila o computador dos slides: o cartucho, e o emulador em Java para WebAssembly.
#
# Uso: ./build.sh <pasta do SelfMat-NES-Emulator já compilado com mvn package>
#
# O emulador precisa das classes do branch feat/mmc5, ou do main depois que a pilha de PRs entrar.
# Precisa do Oracle GraalVM 25 (GRAALVM_HOME) e do Binaryen (wasm-as no PATH):
# https://github.com/WebAssembly/binaryen/releases
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
CLASSES="${1:?informe a pasta do emulador}/target/classes"
OUTPUT="$HERE/../../assets/selfmat-nes"
WORK=$(mktemp -d)
JAVA_BIN="${GRAALVM_HOME:?aponte GRAALVM_HOME para o Oracle GraalVM 25}/bin"

python3 "$HERE/build_rom.py" "$OUTPUT"

find "$HERE/java" -name '*.java' -print0 |
  xargs -0 "$JAVA_BIN/javac" -parameters --add-modules org.graalvm.webimage.api -cp "$CLASSES" -d "$WORK/classes"
cd "$WORK"
"$JAVA_BIN/native-image" --tool:svm-wasm --add-modules org.graalvm.webimage.api -O3 \
  -cp "$WORK/classes:$CLASSES" -o machine talk.Machine
cp machine.js machine.js.wasm "$OUTPUT/"
ls -l "$OUTPUT"/machine.js*
