# Opaque Math

Opaque Math is a small language in the manner of MATLAB, for seeing the math of a sound and of a module. It
lives in the **Math** tab of the bottom panel (View > Math, Ctrl+Shift+M). Each command is a block: the command,
then its text, its errors (in red) and its figures, drawn as research-paper figures. The Workspace on the right
lists the variables. `clc` clears the window; Up and Down recall earlier commands.

It reads the patch: `node('id')` gives a node's last render, `impulse('id')` measures a Code or C++ module.
A Code node's Reference page also shows its math typeset from the opx source (Math, at the top): each
process line as an equation, with the states and parameters under "where".

## The language

```matlab
x = 3                      % no ';': the value is shown
y = [1 2 3; 4 5 6];        % a 2x3 matrix; ';' starts a row and silences the statement
t = 0:1/44100:0.01;        % a range a:step:b (a row)
z = 2 + 3i;                % complex numbers (i or j)
s = 'text';                % text in '...' or "..."
```

- **Operators**, loosest first: `||` `&&` `|` `&`, comparisons `== ~= < <= > >=`, the range `:`, `+ -`,
  `* / .* ./ \ .\`, unary `- + ~`, then `^ .^`, then `'` (conjugate transpose) and `.'` (transpose).
  `2^3^2` is 64 (left to right) and `-2^2` is -4, as in MATLAB.
- **Element by element**: `.* ./ .^`, and `+ -`, with implicit expansion: `[1; 2] + [10 20 30]` is 2x3.
  `*` multiplies matrices.
- **Indexing** starts at 1: `x(3)`, `x(end)`, `x(end-1)`, `x(2:4)`, `x(:)` (as a column), `m(r, c)`,
  `m(:, 2)`. A comparison gives a logical array that selects: `x(x > 0)`.
- **Changing**: `x(5) = 1` grows `x`, `x(2) = []` deletes, `m(2, 3) = 7` grows a matrix.
- **Control**: `if … elseif … else … end`, `for k = 1:10 … end`, `while … end`, `break`, `continue`.
- `%` starts a comment; `...` continues a line; `,` or `;` separate statements on one line.
- `[a, b] = f(x)` takes several results (`~` skips one).
- **Command syntax**: `hold on`, `grid off`, `help fft`, `clear x` pass words as text.

## Differences from MATLAB

- Two dimensions only. No cell arrays, structs or user-defined functions yet.
- `/` and `\` divide by a single number only; use `./` element by element. `^` raises a square matrix to a
  whole power.
- Each plot starts a new figure in the window unless `hold on`.
- A run stops after 20,000,000 loop steps, so a mistake cannot hang the app.

## Functions

`help` lists them all; `help name` describes one.

| Group | Functions |
|---|---|
| Constants | `pi e Inf NaN eps i j true false` |
| Sizes and making | `size numel length isempty zeros ones eye linspace logspace rand randn rng repmat reshape colon transpose` |
| Text and the window | `disp num2str error clear who help` (and `clc` in the panel) |
| Element by element | `sin cos tan asin acos atan sinh cosh tanh exp log log10 log2 sqrt abs real imag conj angle floor ceil round fix sign mod rem atan2 hypot power` |
| Reductions (per column) | `sum prod mean max min cumsum var std any all rms` |
| Order and search | `find sort fliplr flipud flip diff` |
| Signal processing | `fft ifft fftshift ifftshift conv filter freqz hann hamming blackman db pow2db db2mag` |
| Plotting | `plot stem stairs scatter semilogx semilogy loglog imagesc surf mesh waterfall spectrogram` |
| Poles and zeros | `roots poly polyval prony zp2tf tf2zp zplane isstable` |
| Files | `audioread audiowrite readmatrix writematrix` |
| Figure text and axes | `title xlabel ylabel zlabel legend grid hold xlim ylim figure colormap` |

Some details:

- `fft(x)` works on any length (quickly), per column, or along a row vector. `fft(x, n)` pads or truncates.
- `filter(b, a, x)` is a direct form II transposed filter, normalised by `a(1)`.
- `[h, w] = freqz(b, a, n)` gives n points from 0 up to pi; `freqz(b, a, n, fs)` gives `w` in Hz.
- `max` and `min` give the 1-based index as a second result; `sort(x, 'descend')` too.
- `log` and `sqrt` of negative numbers are complex, as in MATLAB.
- `spectrogram(x, n, overlap, fs)` draws |FFT| in dB of Hann-windowed frames (n defaults to 512).
- Plot styles: `plot(x, y, '.')` draws points, `'stem'` stems; `'DisplayName', 'label'` names a series.
- `colormap` takes `viridis`, `gray`, `red` or `parula`. Drag a surface to turn it; double-click resets it.

- `[b, a] = prony(h, nb, na)` fits a filter of those orders to an impulse response; `zplane(b, a)` draws its
  poles (x) and zeros (o) with the unit circle; `isstable(a)` says whether every pole is inside it.
- `[y, fs] = audioread(file)` gives one column per channel; `audiowrite(file, y, fs)` writes 32-bit float WAV
  (`'BitsPerSample', 16` or 24 for integers). `readmatrix` / `writematrix` read and write CSV exactly.

## Reading the patch

| Function | What it gives |
|---|---|
| `nodes` | The thread's nodes, and which have a render. |
| `node('id')` | The node's last rendered sound, one column per channel (render first: F5). |
| `fs`, `fs('id')` | The sample rate of the last render, or of a node's sound. |
| `impulse('id', n, fs)` | The impulse response of a Code or C++ node's module with its settings (n defaults to 4096). |

## Examples

A sine and its spectrum:

```matlab
fs = 44100; t = (0:4409)/fs;
x = sin(2*pi*1000*t);
X = abs(fft(x)); f = (0:length(X)-1)*fs/length(X);
plot(f(1:end/2), db(X(1:end/2))); xlabel('Frequency (Hz)'); ylabel('Level (dB)')
```

A module's frequency response, measured from the patch:

```matlab
h = impulse('lowpass1');
[H, f] = freqz(h, 1, 2048, 44100);
semilogx(f(2:end), db(H(2:end))); grid on; title('Response of lowpass1')
```

A module's poles and zeros (a second-order fit to its impulse response):

```matlab
h = impulse('lowpass1');
[b, a] = prony(h, 2, 2);
zplane(b, a)
isstable(a)
```

A one-pole filter, written out and checked:

```matlab
y = filter(1, [1 -0.5], [1 0 0 0])     % 1 0.5 0.25 0.125
```

What the patch sounds like over time:

```matlab
x = node('out');
spectrogram(x(:, 1), 1024, 512, fs)
```

Building an array in a loop, and masks:

```matlab
p = [];
for k = 1:8, p(k) = 2^k; end
p(p > 20)                               % 32 64 128 256
```
