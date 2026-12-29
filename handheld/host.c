// handheld/host.c — opens the console's screen, pad and sound for JavaScript running in QuickJS. All decisions live in the script.
// Everything is drawn into a small picture first, then shown enlarged with hard pixels.
#include <SDL.h>
#include <SDL_opengles2.h>
#include <math.h>
#include "quickjs-libc.h"
#include "font8x8_basic.h"

#define GL_FUNCS(X) X(PFNGLCREATESHADERPROC, glCreateShader) X(PFNGLSHADERSOURCEPROC, glShaderSource) X(PFNGLCOMPILESHADERPROC, glCompileShader) \
  X(PFNGLGETSHADERIVPROC, glGetShaderiv) X(PFNGLGETSHADERINFOLOGPROC, glGetShaderInfoLog) X(PFNGLCREATEPROGRAMPROC, glCreateProgram) \
  X(PFNGLATTACHSHADERPROC, glAttachShader) X(PFNGLBINDATTRIBLOCATIONPROC, glBindAttribLocation) X(PFNGLLINKPROGRAMPROC, glLinkProgram) \
  X(PFNGLGETPROGRAMIVPROC, glGetProgramiv) X(PFNGLUSEPROGRAMPROC, glUseProgram) X(PFNGLGETUNIFORMLOCATIONPROC, glGetUniformLocation) \
  X(PFNGLUNIFORM4FPROC, glUniform4f) X(PFNGLGENBUFFERSPROC, glGenBuffers) X(PFNGLBINDBUFFERPROC, glBindBuffer) X(PFNGLBUFFERDATAPROC, glBufferData) \
  X(PFNGLENABLEVERTEXATTRIBARRAYPROC, glEnableVertexAttribArray) X(PFNGLVERTEXATTRIBPOINTERPROC, glVertexAttribPointer) X(PFNGLDRAWARRAYSPROC, glDrawArrays) \
  X(PFNGLGENTEXTURESPROC, glGenTextures) X(PFNGLBINDTEXTUREPROC, glBindTexture) X(PFNGLTEXIMAGE2DPROC, glTexImage2D) X(PFNGLTEXPARAMETERIPROC, glTexParameteri) \
  X(PFNGLGENFRAMEBUFFERSPROC, glGenFramebuffers) X(PFNGLBINDFRAMEBUFFERPROC, glBindFramebuffer) X(PFNGLFRAMEBUFFERTEXTURE2DPROC, glFramebufferTexture2D) \
  X(PFNGLGENRENDERBUFFERSPROC, glGenRenderbuffers) X(PFNGLBINDRENDERBUFFERPROC, glBindRenderbuffer) X(PFNGLRENDERBUFFERSTORAGEPROC, glRenderbufferStorage) \
  X(PFNGLFRAMEBUFFERRENDERBUFFERPROC, glFramebufferRenderbuffer) X(PFNGLCHECKFRAMEBUFFERSTATUSPROC, glCheckFramebufferStatus) \
  X(PFNGLVIEWPORTPROC, glViewport) X(PFNGLCLEARCOLORPROC, glClearColor) X(PFNGLCLEARPROC, glClear) X(PFNGLENABLEPROC, glEnable) X(PFNGLDISABLEPROC, glDisable) \
  X(PFNGLBLENDFUNCPROC, glBlendFunc) X(PFNGLFINISHPROC, glFinish) X(PFNGLGETERRORPROC, glGetError) X(PFNGLGETSTRINGPROC, glGetString) X(PFNGLREADPIXELSPROC, glReadPixels) \
  X(PFNGLPIXELSTOREIPROC, glPixelStorei)
#define X(t, n) static t p_##n;
GL_FUNCS(X)
#undef X

enum { FLOATS = 8, MAXQ = 8192 };                      // per corner: x y u v r g b a
static SDL_Window *win; static SDL_GameController *pad; static SDL_Joystick *joy; static SDL_AudioDeviceID snd;
static int W, H, tw, th, quit, triN; static unsigned held;
static GLuint prog, font, fbo, pic, depth, stream, triBuf; static GLint uView;
static float v[MAXQ * 6 * FLOATS];

static JSValue fail(JSContext *c, const char *what) { return JS_ThrowInternalError(c, "%s: %s", what, SDL_GetError()); }

static GLuint shader(GLenum kind, const char *src, char *err, int n) {
  GLuint s = p_glCreateShader(kind); GLint ok; p_glShaderSource(s, 1, &src, NULL); p_glCompileShader(s); p_glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
  if (!ok) { p_glGetShaderInfoLog(s, n, NULL, err); return 0; }
  return s;
}
static void openPad(int i) {
  if (joy) return;
  if (SDL_IsGameController(i) && (pad = SDL_GameControllerOpen(i))) joy = SDL_GameControllerGetJoystick(pad); else joy = SDL_JoystickOpen(i);
}

// open() -> text describing what the console gave us
static JSValue js_open(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  if (SDL_Init(SDL_INIT_VIDEO)) return fail(c, "screen");
  SDL_InitSubSystem(SDL_INIT_GAMECONTROLLER); SDL_InitSubSystem(SDL_INIT_AUDIO);      // the test goes on without either; the report says so
  SDL_GL_SetAttribute(SDL_GL_CONTEXT_PROFILE_MASK, SDL_GL_CONTEXT_PROFILE_ES); SDL_GL_SetAttribute(SDL_GL_CONTEXT_MAJOR_VERSION, 2); SDL_GL_SetAttribute(SDL_GL_CONTEXT_MINOR_VERSION, 0);
  win = SDL_CreateWindow("Circumference", 0, 0, 1024, 768, SDL_WINDOW_OPENGL | SDL_WINDOW_FULLSCREEN_DESKTOP);
  if (!win) return fail(c, "window");
  if (!SDL_GL_CreateContext(win)) return fail(c, "graphics");
#define X(t, n) if (!(p_##n = (t)SDL_GL_GetProcAddress(#n))) return fail(c, #n);
  GL_FUNCS(X)
#undef X
  SDL_ShowCursor(0); SDL_GL_SetSwapInterval(0); SDL_GL_GetDrawableSize(win, &W, &H);
  char err[512] = "link";
  GLuint vs = shader(GL_VERTEX_SHADER, "attribute vec4 p; attribute vec4 k; uniform vec4 view; varying vec4 col; varying vec2 uv; void main(){ col = k; uv = p.zw; gl_Position = vec4(p.xy * view.xy + view.zw, fract(p.x * .37) * .9, 1.); }", err, sizeof err);
  GLuint fs = vs ? shader(GL_FRAGMENT_SHADER, "precision mediump float; uniform sampler2D t; varying vec4 col; varying vec2 uv; void main(){ gl_FragColor = col * texture2D(t, uv); }", err, sizeof err) : 0;
  GLint ok = 0;
  if (fs) { prog = p_glCreateProgram(); p_glAttachShader(prog, vs); p_glAttachShader(prog, fs); p_glBindAttribLocation(prog, 0, "p"); p_glBindAttribLocation(prog, 1, "k"); p_glLinkProgram(prog); p_glGetProgramiv(prog, GL_LINK_STATUS, &ok); }
  if (!ok) return JS_ThrowInternalError(c, "shader: %s", err);
  p_glUseProgram(prog); uView = p_glGetUniformLocation(prog, "view");
  static unsigned char px[64 * 128][4];                                               // 16 x 8 letters; letter 0 is a solid block
  for (int g = 0; g < 128; g++) for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) { unsigned char *q = px[(g / 16 * 8 + y) * 128 + g % 16 * 8 + x]; q[0] = q[1] = q[2] = 255; q[3] = !g || (font8x8_basic[g][y] >> x & 1) ? 255 : 0; }
  GLuint tex[2]; p_glGenTextures(2, tex); font = tex[0]; pic = tex[1];
  for (int i = 0; i < 2; i++) { p_glBindTexture(GL_TEXTURE_2D, tex[i]); p_glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_NEAREST); p_glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_NEAREST); p_glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); p_glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE); }
  p_glBindTexture(GL_TEXTURE_2D, font); p_glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, 128, 64, 0, GL_RGBA, GL_UNSIGNED_BYTE, px);
  p_glGenFramebuffers(1, &fbo); p_glGenRenderbuffers(1, &depth); p_glGenBuffers(1, &stream); p_glGenBuffers(1, &triBuf);
  p_glEnableVertexAttribArray(0); p_glEnableVertexAttribArray(1); p_glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
  for (int i = 0; i < SDL_NumJoysticks(); i++) openPad(i);
  SDL_AudioSpec want = { .freq = 44100, .format = AUDIO_S16SYS, .channels = 1, .samples = 1024 };
  snd = SDL_OpenAudioDevice(NULL, 0, &want, NULL, 0); if (snd) SDL_PauseAudioDevice(snd, 0);
  SDL_version sv; SDL_GetVersion(&sv); char out[900];
  snprintf(out, sizeof out, "SDL %d.%d.%d video %s, screen %dx%d\ngraphics %s | %s\npad %s (%s, %d buttons, %d sticks axes, %d hats)\nsound %s", sv.major, sv.minor, sv.patch, SDL_GetCurrentVideoDriver(), W, H,
    p_glGetString(GL_RENDERER), p_glGetString(GL_VERSION), joy ? SDL_JoystickName(joy) : "NONE", pad ? "known layout" : "unknown layout", joy ? SDL_JoystickNumButtons(joy) : 0, joy ? SDL_JoystickNumAxes(joy) : 0, joy ? SDL_JoystickNumHats(joy) : 0, snd ? SDL_GetCurrentAudioDriver() : SDL_GetError());
  return JS_NewString(c, out);
}
static void attribs(void) { p_glVertexAttribPointer(0, 4, GL_FLOAT, 0, FLOATS * 4, (void *)0); p_glVertexAttribPointer(1, 4, GL_FLOAT, 0, FLOATS * 4, (void *)16); }

// target(w, h): the size of the small picture
static JSValue js_target(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  JS_ToInt32(c, &tw, a[0]); JS_ToInt32(c, &th, a[1]);
  p_glBindTexture(GL_TEXTURE_2D, pic); p_glTexImage2D(GL_TEXTURE_2D, 0, GL_RGB, tw, th, 0, GL_RGB, GL_UNSIGNED_BYTE, NULL);
  p_glBindRenderbuffer(GL_RENDERBUFFER, depth); p_glRenderbufferStorage(GL_RENDERBUFFER, GL_DEPTH_COMPONENT16, tw, th);
  p_glBindFramebuffer(GL_FRAMEBUFFER, fbo); p_glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, pic, 0); p_glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, depth);
  if (p_glCheckFramebufferStatus(GL_FRAMEBUFFER) != GL_FRAMEBUFFER_COMPLETE) return JS_ThrowInternalError(c, "picture %dx%d refused", tw, th);
  return JS_UNDEFINED;
}
// begin(): clear the small picture and draw into it
static JSValue js_begin(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  p_glBindFramebuffer(GL_FRAMEBUFFER, fbo); p_glViewport(0, 0, tw, th); p_glClearColor(.04f, .02f, .08f, 1); p_glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT); return JS_UNDEFINED;
}
static float *corner(float *o, float x, float y, float u, float w, const float *k) { o[0] = x; o[1] = y; o[2] = u; o[3] = w; memcpy(o + 4, k, 16); return o + FLOATS; }
static float *quad(float *o, float x, float y, float w, float h, float u0, float v0, float u1, float v1, const float *k) {
  o = corner(o, x, y, u0, v0, k); o = corner(o, x + w, y, u1, v0, k); o = corner(o, x, y + h, u0, v1, k);
  o = corner(o, x, y + h, u0, v1, k); o = corner(o, x + w, y, u1, v0, k); return corner(o, x + w, y + h, u1, v1, k);
}
// quads(Float32Array, count): each is x y w h letter r g b a
static JSValue js_quads(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  size_t off, len, per, size; int count; JS_ToInt32(c, &count, a[1]);
  JSValue ab = JS_GetTypedArrayBuffer(c, a[0], &off, &len, &per); if (JS_IsException(ab)) return ab;
  uint8_t *base = JS_GetArrayBuffer(c, &size, ab); JS_FreeValue(c, ab);
  if (!base || per != 4 || count < 0 || count > MAXQ || (size_t)count * 36 > len) return JS_ThrowRangeError(c, "quads");
  const float *q = (const float *)(base + off); float *o = v;
  for (int i = 0; i < count; i++, q += 9) { int g = (int)q[4] & 127; float u = g % 16 / 16.f, w = g / 16 / 8.f, e = g ? 0 : 1 / 256.f; o = quad(o, q[0], q[1], q[2], q[3], u + e, w + e, u + 1 / 16.f - e, w + 1 / 8.f - e, q + 5); }
  p_glUniform4f(uView, 2.f / tw, -2.f / th, -1, 1); p_glBindTexture(GL_TEXTURE_2D, font); p_glEnable(GL_BLEND); p_glDisable(GL_DEPTH_TEST);
  p_glBindBuffer(GL_ARRAY_BUFFER, stream); p_glBufferData(GL_ARRAY_BUFFER, (char *)o - (char *)v, v, GL_STREAM_DRAW); attribs(); p_glDrawArrays(GL_TRIANGLES, 0, count * 6);
  return JS_UNDEFINED;
}
// tris(count): that many triangles kept on the graphics chip, always covering the screen about twice, so only the count changes
static JSValue js_tris(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  int count; JS_ToInt32(c, &count, a[0]);
  if (count < 1 || count > 1000000) return JS_ThrowRangeError(c, "tris");
  p_glBindBuffer(GL_ARRAY_BUFFER, triBuf);
  if (count != triN) {
    float *b = malloc((size_t)count * 3 * FLOATS * 4), *o = b, s = sqrtf(16.f / count); if (!b) return JS_ThrowOutOfMemory(c);
    srand(7);
    for (int i = 0; i < count; i++) { float x = rand() / (float)RAND_MAX * 2 - 1, y = rand() / (float)RAND_MAX * 2 - 1, k[4] = { x * .5f + .5f, y * .5f + .5f, .7f, 1 }; o = corner(o, x, y, .01f, .01f, k); o = corner(o, x + s, y, .05f, .01f, k); o = corner(o, x, y + s, .01f, .1f, k); }
    p_glBufferData(GL_ARRAY_BUFFER, (char *)o - (char *)b, b, GL_STATIC_DRAW); free(b); triN = count;
  }
  p_glUniform4f(uView, 1, 1, 0, 0); p_glBindTexture(GL_TEXTURE_2D, font); p_glDisable(GL_BLEND); p_glEnable(GL_DEPTH_TEST); attribs(); p_glDrawArrays(GL_TRIANGLES, 0, count * 3);
  return JS_UNDEFINED;
}
// finish(): enlarge the small picture onto the screen and wait until the graphics chip is done
static JSValue js_finish(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  static const float white[4] = { 1, 1, 1, 1 }; int z = W / tw < H / th ? W / tw : H / th; if (z < 1) z = 1;
  p_glBindFramebuffer(GL_FRAMEBUFFER, 0); p_glViewport((W - tw * z) / 2, (H - th * z) / 2, tw * z, th * z); p_glClearColor(0, 0, 0, 1); p_glClear(GL_COLOR_BUFFER_BIT);
  p_glUniform4f(uView, 1, 1, 0, 0); p_glBindTexture(GL_TEXTURE_2D, pic); p_glDisable(GL_BLEND); p_glDisable(GL_DEPTH_TEST);
  quad(v, -1, -1, 2, 2, 0, 0, 1, 1, white); p_glBindBuffer(GL_ARRAY_BUFFER, stream); p_glBufferData(GL_ARRAY_BUFFER, 6 * FLOATS * 4, v, GL_STREAM_DRAW); attribs(); p_glDrawArrays(GL_TRIANGLES, 0, 6); p_glFinish();
  GLenum e = p_glGetError(); return e ? JS_ThrowInternalError(c, "graphics error %x", e) : JS_UNDEFINED;
}
static JSValue js_swap(JSContext *c, JSValueConst t, int n, JSValueConst *a) { SDL_GL_SwapWindow(win); return JS_UNDEFINED; }
static JSValue js_sleep(JSContext *c, JSValueConst t, int n, JSValueConst *a) { int ms; JS_ToInt32(c, &ms, a[0]); SDL_Delay(ms > 0 ? ms : 0); return JS_UNDEFINED; }
// shot(file): save what is on the screen, for checking on a computer
static JSValue js_shot(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  SDL_Surface *s = SDL_CreateRGBSurfaceWithFormat(0, W, H, 32, SDL_PIXELFORMAT_RGBA32); const char *f = JS_ToCString(c, a[0]); int bad = 1;
  if (s && f) { char *row = malloc(W * 4); p_glReadPixels(0, 0, W, H, GL_RGBA, GL_UNSIGNED_BYTE, s->pixels); for (int y = 0; row && y < H / 2; y++) { char *p = (char *)s->pixels + y * s->pitch, *q = (char *)s->pixels + (H - 1 - y) * s->pitch; memcpy(row, p, W * 4); memcpy(p, q, W * 4); memcpy(q, row, W * 4); } free(row); bad = SDL_SaveBMP(s, f); }
  JS_FreeCString(c, f); SDL_FreeSurface(s); return JS_NewBool(c, !bad);
}
// tone(hz, ms)
static JSValue js_tone(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  static Sint16 b[44100]; double hz, ms; JS_ToFloat64(c, &hz, a[0]); JS_ToFloat64(c, &ms, a[1]); int k = ms * 44.1; if (k > 44100) k = 44100;
  for (int i = 0; i < k; i++) b[i] = fmod(i * hz / 44100, 1) < .5 ? 3000 : -3000;
  return JS_NewBool(c, snd && k > 0 && !SDL_QueueAudio(snd, b, k * 2));
}
// poll() -> [held bits, "what was pressed" or ""]; bits: up down left right A B X Y L R start select, 4096 = close
static JSValue js_poll(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
  static const int map[] = { SDL_CONTROLLER_BUTTON_DPAD_UP, SDL_CONTROLLER_BUTTON_DPAD_DOWN, SDL_CONTROLLER_BUTTON_DPAD_LEFT, SDL_CONTROLLER_BUTTON_DPAD_RIGHT, SDL_CONTROLLER_BUTTON_A, SDL_CONTROLLER_BUTTON_B, SDL_CONTROLLER_BUTTON_X, SDL_CONTROLLER_BUTTON_Y, SDL_CONTROLLER_BUTTON_LEFTSHOULDER, SDL_CONTROLLER_BUTTON_RIGHTSHOULDER, SDL_CONTROLLER_BUTTON_START, SDL_CONTROLLER_BUTTON_BACK };
  static const int keys[] = { SDL_SCANCODE_UP, SDL_SCANCODE_DOWN, SDL_SCANCODE_LEFT, SDL_SCANCODE_RIGHT, SDL_SCANCODE_Z, SDL_SCANCODE_X, SDL_SCANCODE_C, SDL_SCANCODE_V, SDL_SCANCODE_Q, SDL_SCANCODE_W, SDL_SCANCODE_RETURN, SDL_SCANCODE_ESCAPE };
  char what[200] = ""; size_t L = 0; SDL_Event e;
  while (SDL_PollEvent(&e)) {
    if (e.type == SDL_QUIT) quit = 1;
    if (e.type == SDL_JOYDEVICEADDED) openPad(e.jdevice.which);
    if (L < 160 && e.type == SDL_JOYBUTTONDOWN) L += snprintf(what + L, sizeof what - L, "button %d ", e.jbutton.button);
    if (L < 160 && e.type == SDL_JOYHATMOTION && e.jhat.value) L += snprintf(what + L, sizeof what - L, "hat %d ", e.jhat.value);
    if (L < 160 && e.type == SDL_JOYAXISMOTION && abs(e.jaxis.value) > 28000) L += snprintf(what + L, sizeof what - L, "axis %d %c ", e.jaxis.axis, e.jaxis.value > 0 ? '+' : '-');
    if (L < 160 && e.type == SDL_KEYDOWN && !e.key.repeat) L += snprintf(what + L, sizeof what - L, "key %s ", SDL_GetScancodeName(e.key.keysym.scancode));
  }
  held = quit ? 4096 : 0; const Uint8 *k = SDL_GetKeyboardState(NULL);
  for (int i = 0; i < 12; i++) if (k[keys[i]] || (pad && SDL_GameControllerGetButton(pad, map[i]))) held |= 1u << i;
  if (joy) {
    int x = pad ? SDL_GameControllerGetAxis(pad, SDL_CONTROLLER_AXIS_LEFTX) : SDL_JoystickNumAxes(joy) > 1 ? SDL_JoystickGetAxis(joy, 0) : 0, y = pad ? SDL_GameControllerGetAxis(pad, SDL_CONTROLLER_AXIS_LEFTY) : SDL_JoystickNumAxes(joy) > 1 ? SDL_JoystickGetAxis(joy, 1) : 0;
    int h = !pad && SDL_JoystickNumHats(joy) ? SDL_JoystickGetHat(joy, 0) : 0;
    if (y < -14000 || h & SDL_HAT_UP) held |= 1; if (y > 14000 || h & SDL_HAT_DOWN) held |= 2; if (x < -14000 || h & SDL_HAT_LEFT) held |= 4; if (x > 14000 || h & SDL_HAT_RIGHT) held |= 8;
  }
  JSValue r = JS_NewArray(c); JS_SetPropertyUint32(c, r, 0, JS_NewUint32(c, held)); JS_SetPropertyUint32(c, r, 1, JS_NewString(c, what)); return r;
}
static const JSCFunctionListEntry funcs[] = {
  JS_CFUNC_DEF("open", 0, js_open), JS_CFUNC_DEF("target", 2, js_target), JS_CFUNC_DEF("begin", 0, js_begin), JS_CFUNC_DEF("quads", 2, js_quads), JS_CFUNC_DEF("tris", 1, js_tris), JS_CFUNC_DEF("finish", 0, js_finish),
  JS_CFUNC_DEF("swap", 0, js_swap), JS_CFUNC_DEF("sleep", 1, js_sleep), JS_CFUNC_DEF("shot", 1, js_shot), JS_CFUNC_DEF("tone", 2, js_tone), JS_CFUNC_DEF("poll", 0, js_poll),
};
int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "usage: circ script.js\n"); return 2; }
  JSRuntime *r = JS_NewRuntime(); js_std_init_handlers(r); JSContext *c = JS_NewContext(r);
  js_init_module_std(c, "std"); js_std_add_helpers(c, argc - 1, argv + 1); JS_SetModuleLoaderFunc2(r, NULL, js_module_loader, js_module_check_attributes, NULL);
  JSValue g = JS_GetGlobalObject(c), o = JS_NewObject(c); JS_SetPropertyFunctionList(c, o, funcs, sizeof funcs / sizeof *funcs); JS_SetPropertyStr(c, g, "C", o); JS_FreeValue(c, g);
  size_t len; char *src = (char *)js_load_file(c, &len, argv[1]); if (!src) { perror(argv[1]); return 2; }
  JSValue m = JS_Eval(c, src, len, argv[1], JS_EVAL_TYPE_MODULE); int bad = JS_IsException(m); if (!bad) { m = js_std_await(c, m); bad = JS_IsException(m); }
  if (bad) js_std_dump_error(c);
  SDL_Quit(); return bad;                                  // the process ends here, so nothing else needs freeing
}
