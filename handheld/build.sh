#!/bin/sh
# Builds the console test: sh handheld/build.sh [arm|pc]. Result: handheld/dist/ (copy its contents to the console's ports_scripts folder).
# Needs git, python3 and internet the first time. The console's own SDL2 is used; here a stand-in with the same function names is enough to link.
set -e
here=$(cd "$(dirname "$0")" && pwd); B="$here/.build"; dist="$here/dist"; mkdir -p "$B"
get() { [ -d "$B/$1" ] || { git init -q "$B/$1.tmp" && git -C "$B/$1.tmp" fetch -q --depth 1 "$2" "$3" && git -C "$B/$1.tmp" checkout -q FETCH_HEAD && mv "$B/$1.tmp" "$B/$1"; }; }
get quickjs https://github.com/bellard/quickjs f0fd61a8dcbd85ab6cacd6fb48bef919c0bb6930
get sdl https://github.com/libsdl-org/SDL refs/tags/release-2.28.5
if [ "$1" = pc ]; then CC=${CC:-cc}; else
  [ -x "$B/zig/bin/python" ] || { python3 -m venv "$B/zig" && "$B/zig/bin/pip" -q install ziglang==0.17.1; }
  CC="$B/zig/bin/python -m ziglang cc -target aarch64-linux-gnu.2.27 -mcpu=cortex_a35"      # old system libraries on purpose: runs on old and new
fi
O="$B/${1:-arm}"; rm -rf "$O"; mkdir -p "$O"; cd "$B/quickjs"
for f in quickjs quickjs-libc libregexp libunicode cutils dtoa; do $CC -O2 -w -fwrapv -D_GNU_SOURCE -DCONFIG_VERSION='"circ"' -c $f.c -o "$O/$f.o" & done; wait
$CC -O2 -Wall -Wno-misleading-indentation -DSDL_USE_BUILTIN_OPENGL_DEFINITIONS -I. -I"$B/sdl/include" -c "$here/host.c" -o "$O/host.o"
tr '\0' '\n' < "$O/host.o" | grep -xE 'SDL_[A-Za-z_]+' | sort -u | sed 's/.*/void &(void) {}/' > "$O/stub.c"
$CC -shared -fPIC -w -fno-builtin -Wl,-soname,libSDL2-2.0.so.0 "$O/stub.c" -o "$O/libSDL2.so"
$CC "$O"/*.o "$O/libSDL2.so" -lm -lpthread -ldl -s -o "$O/circ"
rm -rf "$dist"; mkdir -p "$dist/circ-test/rules"; cp "$O/circ" "$here/test.js" "$dist/circ-test/"; cp LICENSE "$dist/circ-test/QuickJS-LICENSE.txt"; cp "$here/circ-info.sh" "$dist/"
for d in core data game world; do cp -r "$here/../mp/src/$d" "$dist/circ-test/rules/"; done
cat > "$dist/circ-test.sh" <<'S'
#!/bin/bash
# Runs the Circumference console test. Results: circ-test/circ-test.txt. The program runs from /tmp because game cards may not allow programs.
cd "$(dirname "$0")/circ-test" || exit 1
cp circ /tmp/circ && chmod +x /tmp/circ && /tmp/circ test.js > circ-errors.txt 2>&1
rm -f /tmp/circ; sync
S
cd "$dist" && python3 -m zipfile -c "$here/dist/circ-console.zip" circ-info.sh circ-test.sh circ-test && ls -l circ-console.zip
