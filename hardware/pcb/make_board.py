#!/usr/bin/env python3
"""Draws ckasa-node, the one circuit board used by every umbrella slot and by the head.

    /usr/bin/python3 make_board.py        (needs KiCad 7 or later)

Places the parts, routes the tracks with a small maze router, pours the copper, runs KiCad's own
design-rule check and writes ckasa-node.kicad_pcb. Change the tables below, not the board file.
"""
import heapq, math, os, random, re, subprocess, sys
import pcbnew
from pcbnew import B_Cu, F_Cu, VECTOR2I

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = '/usr/share/kicad/footprints/'
W, H = 40.4, 31.0
mm = pcbnew.FromMM
P = lambda x, y: VECTOR2I(mm(x), mm(y))

# ref: (library, footprint, value, x, y, rotation, {pad: net}, fitted on)
R = 'Resistor_SMD', 'R_0805_2012Metric'
C = 'Capacitor_SMD', 'C_0805_2012Metric'
SO = 'Package_SO', 'SOIC-8_3.9x4.9mm_P1.27mm'
FET = 'Package_TO_SOT_SMD', 'SOT-23'
HDR = 'Connector_PinHeader_2.54mm'
XH = 'Connector_JST', 'JST_XH_B4B-XH-A_1x04_P2.50mm_Vertical'
BUS = {1: 'BUS5V', 2: 'GND', 3: 'A', 4: 'B'}
PARTS = {
    'J3': (HDR, 'PinHeader_1x08_P2.54mm_Vertical', 'RC522', 1.65, 1.75, 0,
           {1: 'SS', 2: 'SCK', 3: 'MOSI', 4: 'MISO', 6: 'GND', 7: '3V3', 8: '3V3'}, 'all'),
    'U1': (None, 'SuperMini', 'ESP32-C3 SuperMini', 12.12, 4.0, 0,
           {1: 'SS', 2: 'SCK', 3: 'MOSI', 6: 'MISO', 7: 'RX', 8: 'TX',
            9: '5V', 10: 'GND', 11: '3V3', 12: 'SERVO', 13: 'PIX', 15: 'SEAT', 16: 'LOCK'}, 'all'),
    'J1': (*XH, 'BUS IN', 24.75, 2.95, -90, BUS, 'all'),
    'J2': (*XH, 'BUS OUT', 24.75, 15.65, -90, BUS, 'all'),
    'J4': (HDR, 'PinHeader_1x03_P2.54mm_Vertical', 'SERVO', 28.75, 1.75, 0, {1: 'GND', 2: '5V', 3: 'SERVO'}, 'all'),
    'J7': (HDR, 'PinHeader_1x03_P2.54mm_Vertical', 'LIGHT', 28.75, 9.55, 0, {1: 'LED5V', 2: 'DIN', 3: 'GND'}, 'all'),
    'J5': (HDR, 'PinHeader_1x02_P2.54mm_Vertical', 'SEAT', 28.75, 17.35, 0, {1: 'SEAT', 2: 'GND'}, 'all'),
    'J6': (HDR, 'PinHeader_1x02_P2.54mm_Vertical', 'LOCK', 28.75, 22.6, 0, {1: 'LOCK', 2: 'GND'}, 'all'),
    'C1': ('Capacitor_THT', 'CP_Radial_D8.0mm_P3.50mm', '470u 10V', 33.5, 4.6, 0, {1: '5V', 2: 'GND'}, 'all'),
    'D1': ('Diode_SMD', 'D_SMA', 'M7', 34.9, 11.0, 0, {1: 'LED5V', 2: '5V'}, 'all'),
    'F1': ('Fuse', 'Fuse_1812_4532Metric', '1.1A', 34.9, 15.6, 180, {1: 'BUS5V', 2: '5V'}, 'all'),
    'U2': (*SO, 'SP3485', 9.3, 7.2, 0, {1: 'RX', 2: 'DE', 3: 'DE', 4: 'GND', 5: 'GND', 6: 'A', 7: 'B', 8: '3V3'}, 'all'),
    'Q1': (*FET, '2N7002', 15.6, 14.2, 0, {1: 'TX', 2: 'GND', 3: 'DE'}, 'all'),
    'R1': (*R, '10k', 15.6, 17.0, 0, {1: 'TX', 2: '3V3'}, 'all'),
    'R2': (*R, '10k', 15.6, 11.4, 0, {1: 'DE', 2: '3V3'}, 'all'),
    'R3': (*R, '10k', 15.6, 19.3, 0, {1: 'RX', 2: '3V3'}, 'all'),
    'R4': (*R, '10k', 15.6, 4.6, 0, {1: 'A', 2: '3V3'}, 'all'),
    'R5': (*R, '10k', 15.6, 6.9, 0, {1: 'B', 2: 'GND'}, 'all'),
    'R6': (*R, '330', 33.7, 19.6, 0, {1: 'DIN', 2: 'PIX'}, 'all'),
    'C2': (*C, '100n', 15.6, 9.2, 0, {1: '3V3', 2: 'GND'}, 'all'),
    # Only on the board in the head: the way in for power, and a second transceiver for the screen
    'J9': ('Connector_USB', 'USB_C_Receptacle_GCT_USB4125-xx-x_6P_TopMnt_Horizontal', 'USB-C 5V 3A', 35.15, 27.35, 0,
           {'A9': 'BUS5V', 'B9': 'BUS5V', 'A12': 'GND', 'B12': 'GND', 'A5': 'CC1', 'B5': 'CC2', 'S1': 'GND'}, 'head'),
    'R10': (*R, '5.1k', 25.0, 27.35, 0, {1: 'GND', 2: 'CC1'}, 'head'),
    'R11': (*R, '5.1k', 25.0, 29.6, 0, {1: 'GND', 2: 'CC2'}, 'head'),
    'J8': (HDR, 'PinHeader_1x04_P2.54mm_Vertical', 'SCREEN', 4.2, 28.8, 90, {1: 'BUS5V', 2: 'GND', 3: 'HTX', 4: 'HRX'}, 'head'),
    'U3': (*SO, 'SP3485', 9.3, 14.6, 0, {1: 'HRX', 2: 'HDE', 3: 'HDE', 4: 'GND', 5: 'GND', 6: 'A', 7: 'B', 8: '3V3'}, 'head'),
    'Q2': (*FET, '2N7002', 9.0, 20.6, 0, {1: 'HTX', 2: 'GND', 3: 'HDE'}, 'head'),
    'R7': (*R, '10k', 15.0, 25.2, 0, {1: 'HTX', 2: '3V3'}, 'head'),
    'R8': (*R, '10k', 8.6, 24.8, 0, {1: 'HDE', 2: '3V3'}, 'head'),
    'R9': (*R, '10k', 18.7, 27.6, 0, {1: 'HRX', 2: '3V3'}, 'head'),
    'C3': (*C, '100n', 15.6, 21.6, 0, {1: '3V3', 2: 'GND'}, 'head'),
}
WIDE = {'BUS5V': 0.9, '5V': 0.6, 'LED5V': 0.5, '3V3': 0.3, 'GND': 0.4}


def super_mini(board):
    """2 x 8 pins, rows 15.24 mm apart. The pads reach out to the module's edge, so it can be soldered
    flat by its half-holes or on pin headers."""
    fp = pcbnew.FOOTPRINT(board)
    fp.SetFPID(pcbnew.LIB_ID('ckasa', 'SuperMini'))
    fp.SetAttributes(pcbnew.FP_THROUGH_HOLE)
    for i in range(16):
        left = i < 8
        pad = pcbnew.PAD(fp)
        pad.SetNumber(str(i + 1))
        pad.SetAttribute(pcbnew.PAD_ATTRIB_PTH)
        pad.SetLayerSet(pad.PTHMask())
        pad.SetShape(pcbnew.PAD_SHAPE_OVAL if i else pcbnew.PAD_SHAPE_RECT)
        pad.SetSize(P(2.2, 1.6))
        pad.SetDrillSize(P(1.0, 1.0))
        pad.SetOffset(P(-0.3 if left else 0.3, 0))
        pad.SetPos0(P(-7.62 if left else 7.62, 2.54 * (i % 8)))
        pad.SetPosition(P(-7.62 if left else 7.62, 2.54 * (i % 8)))
        fp.Add(pad)
    for layer, w in ((pcbnew.F_SilkS, 0.12), (pcbnew.F_Fab, 0.1)):
        box = [(-9, -2.0), (9, -2.0), (9, 20.5), (-9, 20.5)]
        for a, b in zip(box, box[1:] + box[:1]):
            s = pcbnew.FP_SHAPE(fp, pcbnew.SHAPE_T_SEGMENT)
            s.SetLayer(layer); s.SetWidth(mm(w))
            s.SetStart0(P(*a)); s.SetEnd0(P(*b)); s.SetStart(P(*a)); s.SetEnd(P(*b))
            fp.Add(s)
    return fp


def build(seed):
    board = pcbnew.BOARD()
    board.SetCopperLayerCount(2)
    ds = board.GetDesignSettings()
    ds.m_TrackMinWidth = mm(0.2)
    ds.m_MinClearance = mm(0.15)
    ds.m_ViasMinSize = mm(0.6)
    ds.m_MinThroughDrill = mm(0.3)
    ds.m_CopperEdgeClearance = mm(0.3)
    ds.SetBoardThickness(mm(1.6))
    ds.m_MinResolvedSpokes = 1
    nc = board.GetAllNetClasses()['Default']
    nc.SetClearance(mm(0.2)); nc.SetTrackWidth(mm(0.25)); nc.SetViaDiameter(mm(0.6)); nc.SetViaDrill(mm(0.3))
    nets = {}
    for ref, part in PARTS.items():
        for n in part[6].values():
            if n not in nets:
                nets[n] = pcbnew.NETINFO_ITEM(board, n)
                board.Add(nets[n])
    for ref, (lib, name, value, x, y, rot, conn, fitted) in PARTS.items():
        fp = super_mini(board) if lib is None else pcbnew.FootprintLoad(LIB + lib + '.pretty', name)
        fp.SetReference(ref); fp.SetValue(value)
        if lib: fp.SetFPID(pcbnew.LIB_ID(lib, name))
        board.Add(fp)
        fp.SetPosition(P(x, y)); fp.SetOrientationDegrees(rot)
        for pad in fp.Pads():
            n = conn.get(pad.GetNumber()) or conn.get(int(pad.GetNumber()) if pad.GetNumber().isdigit() else None)
            if n: pad.SetNet(nets[n])
        for t in (fp.Reference(), fp.Value()):
            t.SetVisible(False)
    outline(board)
    return board, nets


def outline(board, r=1.0):
    pts = [(r, 0, W - r, 0), (W, r, W, H - r), (W - r, H, r, H), (0, H - r, 0, r)]
    for x1, y1, x2, y2 in pts:
        s = pcbnew.PCB_SHAPE(board, pcbnew.SHAPE_T_SEGMENT)
        s.SetStart(P(x1, y1)); s.SetEnd(P(x2, y2)); s.SetLayer(pcbnew.Edge_Cuts); s.SetWidth(mm(0.1)); board.Add(s)
    k = r * (1 - math.sqrt(0.5))
    for a, m, b in (((0, r), (k, k), (r, 0)), ((W - r, 0), (W - k, k), (W, r)),
                    ((W, H - r), (W - k, H - k), (W - r, H)), ((r, H), (k, H - k), (0, H - r))):
        s = pcbnew.PCB_SHAPE(board, pcbnew.SHAPE_T_ARC)
        s.SetArcGeometry(P(*a), P(*m), P(*b)); s.SetLayer(pcbnew.Edge_Cuts); s.SetWidth(mm(0.1)); board.Add(s)


# --- routing -------------------------------------------------------------------------------------
G = 0.1
NX, NY = int(round(W / G)) + 1, int(round(H / G)) + 1
CLEAR = 0.21
VIA_R = 0.3


class Router:
    """Two layers, 0.1 mm grid. Every obstacle is kept as (net, layer, shape), and the blocked cells for
    a net and width are worked out from all obstacles of other nets."""

    def __init__(self, board, nets):
        self.board, self.nets = board, nets
        self.items = []  # (net, layers, x1, y1, x2, y2, half width) capsules, or rects with hw < 0
        self.drills = []
        for fp in board.GetFootprints():
            for pad in fp.Pads():
                self.add_pad(pad)

    def add_pad(self, pad):
        net = pad.GetNetname() or f'?{id(pad)}'
        layers = tuple(i for i, l in enumerate((F_Cu, B_Cu)) if pad.IsOnLayer(l))
        bb = pad.GetBoundingBox()
        r = tuple(pcbnew.ToMM(v) for v in (bb.GetLeft(), bb.GetTop(), bb.GetRight(), bb.GetBottom()))
        if not layers:
            layers = (0, 1)  # a locating hole
        self.items.append((net, layers, *r, -1))

    def blocked(self, net, half):
        """Per layer, a bytearray: 1 where the centre of a track of this half width may not go."""
        out = [bytearray(NX * NY) for _ in range(2)]
        edge = int(math.ceil((0.32 + half) / G))
        for m in out:
            for y in range(NY):
                if y < edge or y >= NY - edge:
                    m[y * NX:(y + 1) * NX] = b'\1' * NX
                else:
                    m[y * NX:y * NX + edge] = b'\1' * edge
                    m[(y + 1) * NX - edge:(y + 1) * NX] = b'\1' * edge
        grow = CLEAR + half
        for n, layers, x1, y1, x2, y2, hw in self.items:
            if n == net: continue
            g = grow + (hw if hw > 0 else 0)
            lx, hx, ly, hy = min(x1, x2) - g, max(x1, x2) + g, min(y1, y2) - g, max(y1, y2) + g
            i0, i1 = max(0, int(math.ceil(lx / G))), min(NX - 1, int(math.floor(hx / G)))
            for j in range(max(0, int(math.ceil(ly / G))), min(NY - 1, int(math.floor(hy / G))) + 1):
                if hw < 0:
                    # rounded by the clearance at the corners
                    dy = max(y1 - j * G, 0, j * G - y2)
                    dx = math.sqrt(max(0, g * g - dy * dy))
                    a, b = max(i0, int(math.ceil((x1 - dx) / G))), min(i1, int(math.floor((x2 + dx) / G)))
                    for l in layers:
                        if b >= a: out[l][j * NX + a:j * NX + b + 1] = b'\1' * (b - a + 1)
                else:
                    for i in range(i0, i1 + 1):
                        if seg_dist(i * G, j * G, x1, y1, x2, y2) < g:
                            for l in layers: out[l][j * NX + i] = 1
        return out

    def route(self, net, half):
        """Joins all pads of the net, nearest first. False if one can't be reached."""
        pads = [p for fp in self.board.GetFootprints() for p in fp.Pads() if p.GetNetname() == net]
        block = self.blocked(net, half)
        viab = self.blocked(net, VIA_R)
        nodes = []
        for p in pads:
            c = p.GetPosition(); x, y = pcbnew.ToMM(c.x), pcbnew.ToMM(c.y)
            layers = [i for i, l in enumerate((F_Cu, B_Cu)) if p.IsOnLayer(l)]
            nodes.append((int(round(x / G)), int(round(y / G)), layers))
        tree = {(nodes[0][0], nodes[0][1], l) for l in nodes[0][2]}
        left = nodes[1:]
        while left:
            goal = {}
            for k, (x, y, ls) in enumerate(left):
                for l in ls: goal[(x, y, l)] = k
            path = self.search(tree, goal, block, viab, [(x, y) for x, y, _ in left])
            if path is None: return False
            k = goal[path[-1]]
            tree.update(path)
            tree.update((left[k][0], left[k][1], l) for l in left[k][2])
            self.lay(net, path, half)
            left.pop(k)
        return True

    def search(self, tree, goal, block, viab, targets):
        h = lambda x, y: min(max(abs(x - a), abs(y - b)) + 0.41 * min(abs(x - a), abs(y - b)) for a, b in targets)
        best, prev, heap = {}, {}, []
        for s in tree:
            best[s] = 0; heapq.heappush(heap, (h(s[0], s[1]), 0, s, None))
        back = 1.25  # the back is the ground plane: stay off it where the front will do
        steps = ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414))
        while heap:
            _, g, s, d = heapq.heappop(heap)
            if g > best.get(s, 1e9): continue
            if s in goal:
                path = [s]
                while s in prev: s = prev[s]; path.append(s)
                return path[::-1]
            x, y, l = s
            for dx, dy, c in steps:
                a, b = x + dx, y + dy
                if not (0 <= a < NX and 0 <= b < NY): continue
                t = (a, b, l)
                if block[l][b * NX + a] and t not in goal: continue
                n = g + c * (back if l else 1) + (0.6 if d and d != (dx, dy) else 0)
                if n < best.get(t, 1e9):
                    best[t] = n; prev[t] = s; heapq.heappush(heap, (n + h(a, b), n, t, (dx, dy)))
            t = (x, y, 1 - l)
            if not viab[0][y * NX + x] and not viab[1][y * NX + x] and self.drill_ok(x * G, y * G):
                n = g + 12
                if n < best.get(t, 1e9):
                    best[t] = n; prev[t] = s; heapq.heappush(heap, (n + h(x, y), n, t, None))
        return None

    def drill_ok(self, x, y):
        """No via inside a pad: the solder would run away through it."""
        for n, layers, x1, y1, x2, y2, hw in self.items:
            if hw < 0 and x1 - 0.32 < x < x2 + 0.32 and y1 - 0.32 < y < y2 + 0.32: return False
        return True

    def lay(self, net, path, half):
        run = [path[0]]
        def flush():
            if len(run) > 1: self.track(net, run[0], run[-1], half)
        for p in path[1:]:
            if p[2] != run[-1][2]:
                flush(); self.via(net, p[0] * G, p[1] * G); run = [p]
            elif len(run) > 1 and (p[0] - run[-1][0], p[1] - run[-1][1]) != (run[-1][0] - run[-2][0], run[-1][1] - run[-2][1]):
                flush(); run = [run[-1], p]
            else:
                run.append(p)
        flush()

    def track(self, net, a, b, half):
        t = pcbnew.PCB_TRACK(self.board)
        t.SetStart(P(round(a[0] * G, 3), round(a[1] * G, 3))); t.SetEnd(P(round(b[0] * G, 3), round(b[1] * G, 3)))
        t.SetLayer((F_Cu, B_Cu)[a[2]]); t.SetWidth(mm(half * 2)); t.SetNet(self.nets[net]); self.board.Add(t)
        self.items.append((net, (a[2],), a[0] * G, a[1] * G, b[0] * G, b[1] * G, half))

    def fatten(self, widest):
        """Makes every supply track as wide as its neighbours allow."""
        for t in list(self.board.GetTracks()):
            net = t.GetNetname()
            if net not in widest or t.GetClass() == 'PCB_VIA': continue
            layer = 0 if t.GetLayer() == F_Cu else 1
            x1, y1, x2, y2 = (pcbnew.ToMM(v) for v in (t.GetStart().x, t.GetStart().y, t.GetEnd().x, t.GetEnd().y))
            n = max(1, int(math.hypot(x2 - x1, y2 - y1) / 0.1))
            room = widest[net] / 2
            for i in range(n + 1):
                x, y = x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n
                room = min(room, x - 0.35, y - 0.35, W - 0.35 - x, H - 0.35 - y)
                for m, ls, a, b, c, d, hw in self.items:
                    if m == net or layer not in ls: continue
                    gap = seg_dist(x, y, a, b, c, d) - hw if hw > 0 else math.hypot(max(a - x, 0, x - c), max(b - y, 0, y - d))
                    room = min(room, gap - CLEAR)
            if room * 2 > pcbnew.ToMM(t.GetWidth()):
                t.SetWidth(mm(round(room * 2, 2)))
                self.items.append((net, (layer,), x1, y1, x2, y2, room))

    def via(self, net, x, y):
        v = pcbnew.PCB_VIA(self.board)
        v.SetPosition(P(round(x, 3), round(y, 3))); v.SetDrill(mm(0.3)); v.SetWidth(mm(0.6)); v.SetNet(self.nets[net]); self.board.Add(v)
        self.items.append((net, (0, 1), x, y, x + 1e-6, y, VIA_R))

    def ground(self):
        """Every ground pad on the front gets its own short track and via down to the plane."""
        for fp in self.board.GetFootprints():
            for p in fp.Pads():
                if p.GetNetname() != 'GND' or p.IsOnLayer(B_Cu): continue
                block = self.blocked('GND', 0.2); viab = self.blocked('GND', VIA_R)
                c = p.GetPosition(); s = (int(round(pcbnew.ToMM(c.x) / G)), int(round(pcbnew.ToMM(c.y) / G)), 0)
                best, prev, heap, end = {s: 0}, {}, [(0, s)], None
                while heap:
                    g, u = heapq.heappop(heap)
                    if g > best[u]: continue
                    x, y, _ = u
                    if not viab[0][y * NX + x] and not viab[1][y * NX + x] and self.drill_ok(x * G, y * G): end = u; break
                    for dx, dy, k in ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.42), (-1, 1, 1.42), (1, -1, 1.42), (-1, -1, 1.42)):
                        t = (x + dx, y + dy, 0)
                        if not (0 <= t[0] < NX and 0 <= t[1] < NY) or block[0][t[1] * NX + t[0]]: continue
                        if g + k < best.get(t, 60): best[t] = g + k; prev[t] = u; heapq.heappush(heap, (g + k, t))
                if end is None: return f"{fp.GetReference()}.{p.GetNumber()}"
                path = [end]
                while path[-1] in prev: path.append(prev[path[-1]])
                self.lay('GND', path[::-1], 0.2)
                self.via('GND', end[0] * G, end[1] * G)
        return None


def seg_dist(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    d = dx * dx + dy * dy
    t = 0 if d == 0 else max(0, min(1, ((px - x1) * dx + (py - y1) * dy) / d))
    return math.hypot(px - x1 - t * dx, py - y1 - t * dy)


def pour(board, nets):
    for layer in (F_Cu, B_Cu):
        z = pcbnew.ZONE(board)
        z.SetLayer(layer); z.SetNet(nets['GND']); z.SetLocalClearance(mm(0.25)); z.SetMinThickness(mm(0.25))
        z.SetThermalReliefGap(mm(0.3)); z.SetThermalReliefSpokeWidth(mm(0.5))
        z.SetIslandRemovalMode(pcbnew.ISLAND_REMOVAL_MODE_ALWAYS)
        o = z.Outline(); o.NewOutline()
        for x, y in ((0.4, 0.4), (W - 0.4, 0.4), (W - 0.4, H - 0.4), (0.4, H - 0.4)): o.Append(mm(x), mm(y))
        board.Add(z)


def text(board, s, x, y, size=0.8, layer=pcbnew.F_SilkS, rot=0, bold=False, just=0, width=1.0):
    """Factories print letters down to 0.8 mm high. Where that is too long, they can be narrower: `width` below 1."""
    t = pcbnew.PCB_TEXT(board)
    t.SetText(s); t.SetPosition(P(x, y)); t.SetLayer(layer); t.SetTextSize(P(size * width, size)); t.SetTextThickness(mm(size * (0.2 if bold else 0.15)))
    t.SetTextAngleDegrees(rot)
    t.SetHorizJustify({-1: pcbnew.GR_TEXT_H_ALIGN_LEFT, 0: pcbnew.GR_TEXT_H_ALIGN_CENTER, 1: pcbnew.GR_TEXT_H_ALIGN_RIGHT}[just])
    if layer == pcbnew.B_SilkS: t.SetMirrored(True)
    board.Add(t)


def check(board, path):
    rpt = os.path.join(HERE, 'drc.txt')
    pcbnew.WriteDRCReport(board, rpt, pcbnew.EDA_UNITS_MILLIMETRES, True)
    text_ = open(rpt).read()
    os.remove(rpt)
    # Not faults of the board: this script has no library table loaded, parts sit under the module on
    # purpose (see bodies()), and printing that meets a pad is cut away by the factory.
    skip = 'lib_footprint_issues', 'courtyards_overlap', 'silk_overlap', 'silk_over_copper', 'silk_edge_clearance'
    found = [b for b in re.split(r'\n(?=\[)', text_) if b.startswith('[') and not b.startswith(tuple(f'[{s}]' for s in skip))]
    return [re.sub(r'\n\*\*.*', '', b, flags=re.S) for b in found]


def bodies(board):
    """Which parts would really touch. Under the module only parts lower than its 2.5 mm pin headers."""
    box = {}
    for fp in board.GetFootprints():
        l = [g.GetBoundingBox() for g in fp.GraphicalItems() if g.GetLayer() == pcbnew.F_Fab and g.GetClass() == 'MGRAPHIC']
        box[fp.GetReference()] = [pcbnew.ToMM(v) for v in (min(r.GetLeft() for r in l), min(r.GetTop() for r in l), max(r.GetRight() for r in l), max(r.GetBottom() for r in l))]
    low = {k for k in box if k[0] in 'RCUQ'} - {'C1', 'U1'}
    names = sorted(box)
    return [f'{a} touches {b}' for i, a in enumerate(names) for b in names[i + 1:]
            if not ('U1' in (a, b) and (a in low or b in low))
            and box[a][0] < box[b][2] and box[b][0] < box[a][2] and box[a][1] < box[b][3] and box[b][1] < box[a][3]]


ORDER = ['BUS5V', '5V', 'LED5V', 'SS', '3V3', 'SCK', 'MOSI', 'MISO', 'DE', 'HDE', 'TX', 'RX', 'A', 'B', 'SERVO', 'PIX', 'DIN', 'SEAT', 'LOCK', 'HTX', 'HRX', 'CC1', 'CC2']


def attempt(order):
    board, nets = build(0)
    r = Router(board, nets)
    fail = r.ground()
    if fail: return 'GND ' + fail
    for n in order:
        if not r.route(n, WIDE.get(n, 0.25) / 2): return n
    r.fatten({'BUS5V': 2.6, '5V': 1.6, 'LED5V': 1.0, '3V3': 0.6})
    pour(board, nets)
    silk(board)
    out = os.path.join(HERE, 'ckasa-node.kicad_pcb')
    board.Save(out)
    # The filler only works on a board that came from a file
    board = pcbnew.LoadBoard(out)
    board.BuildConnectivity()
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    board.Save(out)
    faults = check(board, out) + bodies(board)
    print('\n'.join(faults) if faults else 'design rules: 0 faults, 0 unconnected, no parts touching')
    return None


def main():
    """Whatever finds no way through goes earlier next time. KiCad's Python doesn't like a second board
    in one process, so every attempt gets its own."""
    if len(sys.argv) > 2:
        fail = attempt(sys.argv[2].split(','))
        print('STUCK' if fail else 'DONE', fail or ''); return 0
    order, rng = list(ORDER), random.Random(1)
    for k in range(int(sys.argv[1]) if len(sys.argv) > 1 else 40):
        got = subprocess.run([sys.executable, __file__, 'try', ','.join(order)], capture_output=True, text=True).stdout
        m = re.search(r'STUCK (\S+)', got)
        if not m:
            print(got[:3000]); print(order); return 0 if 'DONE' in got else 1
        print(f'try {k}: stuck on {m[1]}', flush=True)
        if m[1] == 'GND': return 1
        i = order.index(m[1]); order.pop(i); order.insert(rng.randrange(0, max(1, i)), m[1])
    return 1


def silk(board):
    f, b = pcbnew.F_SilkS, pcbnew.B_SilkS
    for s, y in (('SERVO', 4.3), ('LIGHT', 12.1), ('SEAT', 18.2), ('LOCK', 21.5)): text(board, s, 30.65, y, 0.8, f, 90, width=0.9)
    for s, x, y in (('U2', 9.3, 10.5), ('U3', 9.3, 18.0), ('Q2', 11.8, 20.6), ('R6', 36.4, 19.6), ('R7', 17.6, 25.2), ('R8', 11.0, 24.8), ('R9', 21.3, 27.6), ('R10', 22.3, 26.1), ('R11', 27.9, 29.6)):
        text(board, s, x, y, 0.8, f)
    # Between the parts under the ESP32 and its right-hand row of pins
    for s, y in (('R4', 4.6), ('R5', 6.9), ('C2', 9.2), ('R2', 11.4), ('Q1', 14.2), ('R1', 17.0), ('R3', 19.3), ('C3', 21.6)): text(board, s, 18.05, y, 0.8, f, width=0.8)
    text(board, 'D1', 34.9, 12.95, 0.8, f); text(board, 'F1', 34.9, 17.75, 0.8, f)
    # The back is what you look at while soldering. Its text is mirrored: with just=1 it still runs to the right as seen from the front.
    text(board, 'CKasa node', 12.1, 8.6, 1.1, b, 0, True)
    text(board, 'v2.0  slot / head', 12.1, 10.5, 0.8, b, width=0.85)
    text(board, 'catfem/', 12.1, 12.4, 0.8, b)
    text(board, 'umbrella-rent', 12.1, 13.7, 0.8, b)
    for s, y in (('GND', 1.75), ('5V', 4.29), ('SIG', 6.83), ('5V', 9.55), ('DIN', 12.09), ('GND', 14.63), ('SEAT', 17.35), ('GND', 19.89), ('LOCK', 22.6), ('GND', 26.1)):
        text(board, s, 29.9, y, 0.8, b, 0, False, 1, 0.85)
    for y0 in (2.95, 15.65):
        for i, s in enumerate(('5V', 'GND', 'A', 'B')): text(board, s, 25.75, y0 + 2.5 * i, 0.8, b, 0, False, 1, 0.72)
    for i, s in enumerate(('5V', 'GND', 'TX', 'RX')): text(board, s, 4.2 + 2.54 * i, 27.1, 0.8, b)


if __name__ == '__main__':
    sys.exit(main())
