import { useState, useEffect, useCallback, useRef } from "react";

// ─── Constants ────────────────────────────────────────────────────────────────
const GOAL = [1, 2, 3, 4, 5, 6, 7, 8, 0];

const TILE_COLORS = {
  0: { bg: "#ECEAE4", border: "1.5px dashed #D1D0CB" },
  1: { bg: "#A78BFA", border: "1px solid #7C3AED" },
  2: { bg: "#6EE7B7", border: "1px solid #059669" },
  3: { bg: "#FCA5A5", border: "1px solid #DC2626" },
  4: { bg: "#93C5FD", border: "1px solid #2563EB" },
  5: { bg: "#FDE68A", border: "1px solid #D97706" },
  6: { bg: "#F9A8D4", border: "1px solid #DB2777" },
  7: { bg: "#6EE7F7", border: "1px solid #0891B2" },
  8: { bg: "#86EFAC", border: "1px solid #16A34A" },
};

// Màu hex thuần để vẽ canvas (screenshot)
const TILE_HEX = ["#ECEAE4","#A78BFA","#6EE7B7","#FCA5A5","#93C5FD","#FDE68A","#F9A8D4","#6EE7F7","#86EFAC"];

// ─── A* Algorithm ─────────────────────────────────────────────────────────────

function manhattanDistance(state) {
  let dist = 0;
  for (let i = 0; i < 9; i++) {
    if (state[i] !== 0) {
      const val = state[i] - 1;
      dist += Math.abs(Math.floor(i / 3) - Math.floor(val / 3))
            + Math.abs((i % 3) - (val % 3));
    }
  }
  return dist;
}

function stateKey(state) { return state.join(","); }

function getNeighbors(state) {
  const bi = state.indexOf(0);
  const r = Math.floor(bi / 3), c = bi % 3;
  const result = [];
  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3) {
      const ni = nr * 3 + nc;
      const ns = [...state];
      [ns[bi], ns[ni]] = [ns[ni], ns[bi]];
      result.push(ns);
    }
  }
  return result;
}

function astar(initial) {
  const goalStr = stateKey(GOAL);
  const initStr = stateKey(initial);
  if (initStr === goalStr) return [initial];

  const open = [];
  const gMap = new Map();
  const parentMap = new Map();

  gMap.set(initStr, 0);
  parentMap.set(initStr, null);
  open.push([manhattanDistance(initial), 0, initial, initStr]);

  let iter = 0;
  while (open.length > 0 && iter++ < 300000) {
    open.sort((a, b) => a[0] - b[0]);
    const [, g, state, key] = open.shift();
    if (key === goalStr) {
      const pathKeys = [];
      let cur = key;
      while (cur !== null) { pathKeys.unshift(cur); cur = parentMap.get(cur); }
      return pathKeys.map((k) => k.split(",").map(Number));
    }
    for (const ns of getNeighbors(state)) {
      const nk = stateKey(ns);
      const ng = g + 1;
      if (!gMap.has(nk) || gMap.get(nk) > ng) {
        gMap.set(nk, ng);
        parentMap.set(nk, key);
        open.push([ng + manhattanDistance(ns), ng, ns, nk]);
      }
    }
  }
  return null;
}

function generateShuffled() {
  let s = [...GOAL];
  for (let i = 0; i < 200; i++) {
    const nb = getNeighbors(s);
    s = nb[Math.floor(Math.random() * nb.length)];
  }
  return s;
}

// ─── Image Splitting ──────────────────────────────────────────────────────────
// pieces[0..7] → tile 1..8 | pieces[8] → vị trí ô trống
function splitImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const SZ = 300;
      const srcSize = Math.min(img.width, img.height);
      const srcX = (img.width - srcSize) / 2;
      const srcY = (img.height - srcSize) / 2;
      const sp = srcSize / 3;
      const pieces = [];
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const cv = document.createElement("canvas");
          cv.width = cv.height = SZ;
          cv.getContext("2d").drawImage(img, srcX + col * sp, srcY + row * sp, sp, sp, 0, 0, SZ, SZ);
          pieces.push(cv.toDataURL("image/jpeg", 0.9));
        }
      }
      URL.revokeObjectURL(url);
      resolve(pieces);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Không đọc được ảnh")); };
    img.src = url;
  });
}

// ─── Screenshot helper ────────────────────────────────────────────────────────
// Vẽ trạng thái bảng ra canvas rồi download PNG
async function downloadScreenshot(boardState, imagePieces, stepLabel) {
  const PIECE = 110, GAP = 6, PAD = 12;
  const BOARD_SZ = 3 * PIECE + 2 * GAP + 2 * PAD;
  const HEADER_H = 44;
  const FOOTER_H = 32;
  const W = BOARD_SZ;
  const H = HEADER_H + BOARD_SZ + FOOTER_H;

  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");

  // Vẽ bo tròn góc
  function rRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Nền toàn màn hình
  ctx.fillStyle = "#1E1B2E";
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = "#fff";
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("N-Puzzle 8 — Thuật toán A*", W / 2, 18);
  ctx.fillStyle = "#A78BFA";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText(stepLabel, W / 2, 36);

  // Nền bảng
  ctx.fillStyle = "#DDDBD4";
  rRect(PAD - 4, HEADER_H, BOARD_SZ - (PAD - 4) * 2 + 8, BOARD_SZ, 14);
  ctx.fill();

  // Preload ảnh nếu có
  let loadedImgs = null;
  if (imagePieces) {
    loadedImgs = await Promise.all(
      imagePieces.map(src => new Promise(res => {
        const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src;
      }))
    );
  }

  // Vẽ từng ô
  boardState.forEach((val, idx) => {
    const row = Math.floor(idx / 3), col = idx % 3;
    const x = PAD + col * (PIECE + GAP);
    const y = HEADER_H + PAD + row * (PIECE + GAP);

    if (val === 0) {
      ctx.fillStyle = "#ECEAE4";
      rRect(x, y, PIECE, PIECE, 10); ctx.fill();
      ctx.strokeStyle = "#C8C6BE"; ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]); rRect(x, y, PIECE, PIECE, 10); ctx.stroke();
      ctx.setLineDash([]);
    } else if (loadedImgs?.[val - 1]) {
      rRect(x, y, PIECE, PIECE, 10);
      ctx.save(); ctx.clip();
      ctx.drawImage(loadedImgs[val - 1], x, y, PIECE, PIECE);
      ctx.restore();
    } else {
      ctx.fillStyle = TILE_HEX[val];
      rRect(x, y, PIECE, PIECE, 10); ctx.fill();
    }
  });

  // Footer: H(n)
  const h = manhattanDistance(boardState);
  ctx.fillStyle = "#888";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`H(n) = ${h}  |  g(n) = ${stepLabel.includes("Bước") ? stepLabel.match(/\d+/)?.[0] ?? "?" : "?"}`, W / 2, H - 10);

  // Download
  const link = document.createElement("a");
  link.download = `npuzzle-${stepLabel.replace(/\s+/g, "-")}.png`;
  link.href = cv.toDataURL("image/png");
  link.click();
}

// ─── Component: Tile ──────────────────────────────────────────────────────────
function Tile({ value, index, onTileClick, isInPlace, disabled, imagePieces }) {
  const tc = TILE_COLORS[value];

  const base = {
    width: "100%", aspectRatio: "1", borderRadius: 10,
    cursor: disabled ? "default" : "pointer",
    transition: "transform 0.12s ease",
    userSelect: "none", overflow: "hidden",
  };
  const onEnter = (e) => { if (!disabled) e.currentTarget.style.transform = "scale(0.91)"; };
  const onLeave = (e) => { e.currentTarget.style.transform = "scale(1)"; };

  if (value === 0) return (
    <div style={{ ...base, backgroundColor: tc.bg, border: tc.border, cursor: "default" }} />
  );

  if (imagePieces?.[value - 1]) return (
    <div onClick={() => !disabled && onTileClick(index)} onMouseEnter={onEnter} onMouseLeave={onLeave}
      style={{ ...base, border: isInPlace ? "3px solid #7C3AED" : "2px solid rgba(255,255,255,0.7)",
        boxShadow: isInPlace ? "0 0 0 1px #7C3AED55" : "0 1px 4px rgba(0,0,0,0.12)" }}>
      <img src={imagePieces[value - 1]} alt="" draggable={false}
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", pointerEvents: "none" }} />
    </div>
  );

  return (
    <div onClick={() => !disabled && onTileClick(index)} onMouseEnter={onEnter} onMouseLeave={onLeave}
      style={{ ...base, backgroundColor: tc.bg, border: isInPlace ? "2.5px solid rgba(0,0,0,0.28)" : tc.border,
        boxShadow: isInPlace ? "0 0 0 2px rgba(0,0,0,0.08)" : "none" }} />
  );
}

// ─── Component: StatCard ──────────────────────────────────────────────────────
function StatCard({ label, value, accent }) {
  return (
    <div style={{ backgroundColor: "#F6F5F0", borderRadius: 10, padding: "10px 14px", textAlign: "center", flex: 1 }}>
      <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", letterSpacing: "0.07em" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 500, color: accent || "#222", marginTop: 2 }}>{value}</div>
    </div>
  );
}

// ─── Component: Btn ───────────────────────────────────────────────────────────
function Btn({ onClick, disabled, variant = "default", children, style: ex }) {
  const [hov, setHov] = useState(false);
  const variants = {
    default: { bg: "#fff",     hbg: "#F0EEE8", color: "#333", border: "0.5px solid #D1D0CB" },
    primary: { bg: "#3C3489",  hbg: "#26215C", color: "#fff", border: "none" },
    danger:  { bg: "#DC2626",  hbg: "#B91C1C", color: "#fff", border: "none" },
    green:   { bg: "#16A34A",  hbg: "#15803D", color: "#fff", border: "none" },
    purple:  { bg: "#7C3AED",  hbg: "#5B21B6", color: "#fff", border: "none" },
    ghost:   { bg: "transparent", hbg: "#F0EEE8", color: "#555", border: "0.5px solid #D1D0CB" },
  };
  const v = variants[variant] || variants.default;
  return (
    <button onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{ flex: 1, padding: "8px 10px", border: v.border, borderRadius: 8,
        backgroundColor: hov && !disabled ? v.hbg : v.bg, color: v.color,
        fontFamily: "inherit", fontSize: 13, cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.42 : 1, display: "flex", alignItems: "center",
        justifyContent: "center", gap: 5, transition: "background 0.12s",
        whiteSpace: "nowrap", ...ex }}>
      {children}
    </button>
  );
}

// ─── Component: MiniBoard (dùng trong review timeline) ────────────────────────
function MiniBoard({ state, isActive, imagePieces, onClick }) {
  return (
    <div onClick={onClick} style={{
      display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 2,
      backgroundColor: isActive ? "#3C3489" : "#DDDBD4",
      borderRadius: 8, padding: 4, cursor: "pointer", flexShrink: 0,
      border: isActive ? "2px solid #7C3AED" : "2px solid transparent",
      boxShadow: isActive ? "0 0 0 3px #7C3AED33" : "none",
      transition: "border-color 0.15s, box-shadow 0.15s",
    }}>
      {state.map((val, i) => {
        if (val === 0) return (
          <div key={i} style={{ width: 14, height: 14, borderRadius: 2,
            backgroundColor: isActive ? "#5B4FA8" : "#C8C5BC" }} />
        );
        if (imagePieces?.[val - 1]) return (
          <div key={i} style={{ width: 14, height: 14, borderRadius: 2, overflow: "hidden" }}>
            <img src={imagePieces[val - 1]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </div>
        );
        return (
          <div key={i} style={{ width: 14, height: 14, borderRadius: 2,
            backgroundColor: TILE_HEX[val], border: "0.5px solid rgba(0,0,0,0.1)" }} />
        );
      })}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function NPuzzle() {
  // Game state
  const [board, setBoard]             = useState([...GOAL]);
  const [moves, setMoves]             = useState(0);
  const [time, setTime]               = useState(0);
  const [isSolving, setIsSolving]     = useState(false);
  const [isFinished, setIsFinished]   = useState(false);
  const [isRunning, setIsRunning]     = useState(false);
  const [message, setMessage]         = useState({ text: "Nhấn Xáo trộn để bắt đầu", type: "idle" });
  const [solveInfo, setSolveInfo]     = useState(null);
  // Image
  const [imagePieces, setImagePieces] = useState(null);
  const [imageLoading, setImageLoading] = useState(false);
  // A* solution path (để xem lại)
  const [solutionPath, setSolutionPath] = useState(null);   // number[][]
  // Review mode
  const [reviewMode, setReviewMode]   = useState(false);
  const [reviewStep, setReviewStep]   = useState(0);

  const timerRef   = useRef(null);
  const solveRef   = useRef(null);
  const fileInput  = useRef(null);
  const timelineRef = useRef(null);

  // ── Timer ──
  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => setTime(t => t + 1), 1000);
    } else clearInterval(timerRef.current);
    return () => clearInterval(timerRef.current);
  }, [isRunning]);

  const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  // ── Hiển thị bảng: review mode → solutionPath[reviewStep], ngược lại → board ──
  const displayBoard = reviewMode && solutionPath ? solutionPath[reviewStep] : board;

  // ── Kiểm tra hoàn thành ──
  const checkWin = useCallback((b) => {
    if (stateKey(b) === stateKey(GOAL)) {
      setIsRunning(false);
      setIsFinished(true);
      setMessage({ text: "🎉 Chúc mừng! Bạn đã giải xong!", type: "success" });
      return true;
    }
    return false;
  }, []);

  // ── Click ô ──
  const handleTileClick = useCallback((idx) => {
    if (isSolving || isFinished || reviewMode) return;
    const bi = board.indexOf(0);
    const r1 = Math.floor(idx / 3), c1 = idx % 3;
    const r2 = Math.floor(bi / 3), c2 = bi % 3;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
    const nb = [...board];
    [nb[bi], nb[idx]] = [nb[idx], nb[bi]];
    setBoard(nb);
    setMoves(m => m + 1);
    if (!checkWin(nb)) setMessage({ text: "Di chuyển ô trống để sắp xếp về đích", type: "playing" });
  }, [board, isSolving, isFinished, reviewMode, checkWin]);

  // ── Xáo trộn ──
  const handleShuffle = useCallback(() => {
    clearTimeout(solveRef.current);
    setIsSolving(false); setIsFinished(false);
    setIsRunning(true); setMoves(0); setTime(0);
    setSolveInfo(null); setSolutionPath(null);
    setReviewMode(false); setReviewStep(0);
    setBoard(generateShuffled());
    setMessage({ text: "Hãy di chuyển các ô hoặc nhấn Giải A*", type: "playing" });
  }, []);

  // ── Giải bằng A* ──
  const handleSolve = useCallback(() => {
    if (isSolving || isFinished) return;
    if (stateKey(board) === stateKey(GOAL)) return;
    setIsSolving(true); setIsRunning(false); setReviewMode(false);
    setMessage({ text: "A* đang tính toán lời giải...", type: "solving" });

    setTimeout(() => {
      const path = astar(board);
      if (!path) {
        setIsSolving(false);
        setMessage({ text: "Không tìm được lời giải!", type: "error" });
        return;
      }
      setSolutionPath(path);                       // ← lưu toàn bộ path để xem lại
      const total = path.length - 1;
      setSolveInfo({ total, current: 0 });
      setMessage({ text: `Tìm được ${total} bước — đang thực hiện...`, type: "solving" });

      let step = 1;
      function animate() {
        if (step >= path.length) {
          setIsSolving(false); setSolveInfo(null);
          setIsFinished(true); setIsRunning(false);
          setMessage({ text: `✅ A* giải xong! ${total} bước tối ưu — nhấn 📽 Xem lại để duyệt từng bước`, type: "success" });
          return;
        }
        setBoard(path[step]);
        setMoves(m => m + 1);
        setSolveInfo({ total, current: step });
        step++;
        solveRef.current = setTimeout(animate, 280);
      }
      animate();
    }, 30);
  }, [board, isSolving, isFinished]);

  // ── Reset ──
  const handleReset = useCallback(() => {
    clearTimeout(solveRef.current);
    setIsSolving(false); setIsFinished(false);
    setIsRunning(false); setMoves(0); setTime(0);
    setSolveInfo(null); setSolutionPath(null);
    setReviewMode(false); setReviewStep(0);
    setBoard([...GOAL]);
    setMessage({ text: "Nhấn Xáo trộn để bắt đầu", type: "idle" });
  }, []);

  // ── Upload ảnh ──
  const handleImageChange = useCallback(async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageLoading(true);
    setMessage({ text: "Đang cắt ảnh thành 9 mảnh...", type: "solving" });
    try {
      const pieces = await splitImage(file);
      setImagePieces(pieces);
      setMessage({ text: "✅ Ảnh đã áp dụng! Nhấn Xáo trộn để chơi.", type: "success" });
    } catch {
      setMessage({ text: "Lỗi khi đọc ảnh. Vui lòng thử lại.", type: "error" });
    } finally { setImageLoading(false); e.target.value = ""; }
  }, []);

  const handleRemoveImage = useCallback(() => {
    setImagePieces(null);
    setMessage({ text: "Đã xóa ảnh. Đang dùng chế độ màu sắc.", type: "idle" });
  }, []);

  // ── Vào chế độ Xem lại ──
  const handleEnterReview = useCallback(() => {
    if (!solutionPath) return;
    setReviewMode(true);
    setReviewStep(0);
    setMessage({ text: "Chế độ xem lại — kéo thanh hoặc nhấn ◀ ▶ để duyệt từng bước", type: "solving" });
  }, [solutionPath]);

  const handleExitReview = useCallback(() => {
    setReviewMode(false);
    setMessage({ text: `✅ A* giải xong! ${solutionPath.length - 1} bước tối ưu`, type: "success" });
  }, [solutionPath]);

  // ── Cuộn timeline đến bước đang active ──
  useEffect(() => {
    if (!reviewMode || !timelineRef.current) return;
    const active = timelineRef.current.querySelector("[data-active='true']");
    if (active) active.scrollIntoView({ inline: "center", behavior: "smooth", block: "nearest" });
  }, [reviewStep, reviewMode]);

  // ── Screenshot ──
  const handleScreenshot = useCallback(async () => {
    const stepLabel = reviewMode && solutionPath
      ? `Bước ${reviewStep} / ${solutionPath.length - 1}`
      : isFinished ? "Hoàn thành" : `Bước ${moves}`;
    await downloadScreenshot(displayBoard, imagePieces, stepLabel);
  }, [displayBoard, imagePieces, reviewMode, reviewStep, solutionPath, isFinished, moves]);

  // ── Dữ liệu tính toán ──
  const heuristic   = manhattanDistance(displayBoard);
  const progressPct = Math.round((1 - heuristic / 28) * 100);
  const isGoal      = stateKey(board) === stateKey(GOAL);
  const tileDisabled = isSolving || reviewMode || isFinished;

  const MSG = {
    idle:    { bg: "#F6F5F0", color: "#666" },
    playing: { bg: "#F6F5F0", color: "#444" },
    solving: { bg: "#EEEDFE", color: "#3C3489" },
    success: { bg: "#EAF3DE", color: "#27500A" },
    error:   { bg: "#FCEBEB", color: "#791F1F" },
  };
  const ms = MSG[message.type] || MSG.idle;

  return (
    <div style={{ fontFamily: "system-ui, sans-serif", maxWidth: 420, margin: "0 auto", padding: "24px 16px" }}>

      {/* ── Header ── */}
      <div style={{ textAlign: "center", marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 500, margin: 0, color: "#111" }}>
          N-Puzzle <span style={{ color: "#888", fontWeight: 400 }}>8-Puzzle</span>
        </h1>
        <p style={{ fontSize: 12, color: "#999", marginTop: 4 }}>
          Thuật toán A* — Heuristic khoảng cách Manhattan
        </p>
      </div>

      {/* ── Stats ── */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <StatCard label="Bước đi" value={reviewMode && solutionPath ? `${reviewStep}/${solutionPath.length - 1}` : moves} />
        <StatCard label="Thời gian" value={formatTime(time)} />
        <StatCard label="H(n)" value={heuristic} accent={heuristic === 0 ? "#16A34A" : "#3C3489"} />
      </div>

      {/* ── Progress bar ── */}
      <div style={{ height: 4, backgroundColor: "#F0EEE8", borderRadius: 2, marginBottom: 14, overflow: "hidden" }}>
        <div style={{ height: "100%", borderRadius: 2, transition: "width 0.4s ease",
          width: `${isGoal || reviewStep === (solutionPath?.length ?? 0) - 1 ? 100 : progressPct}%`,
          backgroundColor: heuristic === 0 ? "#16A34A" : "#7F77DD" }} />
      </div>

      {/* ── Board ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7,
        backgroundColor: "#DDDBD4", borderRadius: 14, padding: 10, marginBottom: 14,
        outline: reviewMode ? "3px solid #7C3AED44" : "none", outlineOffset: 2 }}>
        {displayBoard.map((val, idx) => (
          <Tile key={idx} value={val} index={idx} onTileClick={handleTileClick}
            isInPlace={val !== 0 && val === GOAL[idx] && heuristic !== 0}
            disabled={tileDisabled} imagePieces={imagePieces} />
        ))}
      </div>

      {/* ── Message ── */}
      <div style={{ backgroundColor: ms.bg, color: ms.color, borderRadius: 8, padding: "9px 14px",
        fontSize: 13, textAlign: "center", marginBottom: 12, minHeight: 36,
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
        {isSolving && solveInfo && <span>Bước {solveInfo.current}/{solveInfo.total} — </span>}
        {message.text}
      </div>

      {/* ─────────────────────────────────────────────────────
          ── REVIEW MODE PANEL ──
      ───────────────────────────────────────────────────── */}
      {reviewMode && solutionPath && (
        <div style={{ marginBottom: 14, padding: "12px", backgroundColor: "#F4F2FE",
          borderRadius: 12, border: "1px solid #C4B5FD" }}>

          {/* Tiêu đề + nút thoát */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: "#3C3489" }}>
              📽 Xem lại — Bước {reviewStep} / {solutionPath.length - 1}
            </span>
            <button onClick={handleExitReview}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13,
                color: "#7C3AED", fontWeight: 500, padding: "2px 6px" }}>
              ✕ Thoát
            </button>
          </div>

          {/* Thanh slider ── */}
          <input type="range" min={0} max={solutionPath.length - 1} value={reviewStep}
            onChange={(e) => setReviewStep(Number(e.target.value))}
            style={{ width: "100%", marginBottom: 10, accentColor: "#7C3AED" }} />

          {/* Nút Đầu / Trước / Tiếp / Cuối ── */}
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            <Btn onClick={() => setReviewStep(0)} disabled={reviewStep === 0} variant="ghost" ex={{ flex: "none", padding: "6px 10px" }}>⏮</Btn>
            <Btn onClick={() => setReviewStep(s => Math.max(0, s - 1))} disabled={reviewStep === 0} variant="ghost">◀ Trước</Btn>
            <Btn onClick={() => setReviewStep(s => Math.min(solutionPath.length - 1, s + 1))}
              disabled={reviewStep === solutionPath.length - 1} variant="purple">Tiếp ▶</Btn>
            <Btn onClick={() => setReviewStep(solutionPath.length - 1)}
              disabled={reviewStep === solutionPath.length - 1} variant="ghost" ex={{ flex: "none", padding: "6px 10px" }}>⏭</Btn>
          </div>

          {/* Thông tin bước hiện tại */}
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <div style={{ flex: 1, backgroundColor: "#EEEDFE", borderRadius: 8, padding: "7px 10px",
              fontSize: 12, color: "#3C3489", textAlign: "center" }}>
              <div style={{ fontWeight: 500 }}>H(n) = {manhattanDistance(solutionPath[reviewStep])}</div>
              <div style={{ color: "#7C7AAA" }}>g(n) = {reviewStep}</div>
            </div>
            <div style={{ flex: 1, backgroundColor: "#EEEDFE", borderRadius: 8, padding: "7px 10px",
              fontSize: 12, color: "#3C3489", textAlign: "center" }}>
              <div style={{ fontWeight: 500 }}>f(n) = {manhattanDistance(solutionPath[reviewStep]) + reviewStep}</div>
              <div style={{ color: "#7C7AAA" }}>g + h</div>
            </div>
            <div style={{ flex: 1, backgroundColor: reviewStep === solutionPath.length - 1 ? "#EAF3DE" : "#EEEDFE",
              borderRadius: 8, padding: "7px 10px", fontSize: 12,
              color: reviewStep === solutionPath.length - 1 ? "#16A34A" : "#3C3489", textAlign: "center" }}>
              <div style={{ fontWeight: 500 }}>{reviewStep === solutionPath.length - 1 ? "✅ Đích" : `Còn ${solutionPath.length - 1 - reviewStep} bước`}</div>
              <div style={{ color: "inherit", opacity: 0.7 }}>đến goal</div>
            </div>
          </div>

          {/* Timeline thumbnail ── */}
          <div style={{ fontSize: 11, color: "#7C7AAA", marginBottom: 6 }}>Timeline — nhấn ô để nhảy đến bước đó:</div>
          <div ref={timelineRef} style={{ display: "flex", gap: 6, overflowX: "auto",
            paddingBottom: 6, scrollbarWidth: "thin" }}>
            {solutionPath.map((state, i) => (
              <div key={i} data-active={i === reviewStep ? "true" : "false"} style={{ flexShrink: 0 }}>
                <MiniBoard state={state} isActive={i === reviewStep}
                  imagePieces={imagePieces} onClick={() => setReviewStep(i)} />
                <div style={{ textAlign: "center", fontSize: 9, color: i === reviewStep ? "#7C3AED" : "#aaa", marginTop: 2 }}>
                  {i}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Controls hàng 1: Xáo / Giải / Reset ── */}
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <Btn onClick={handleShuffle} disabled={isSolving}>🔀 Xáo trộn</Btn>
        <Btn onClick={handleSolve} disabled={isSolving || isGoal || reviewMode} variant="primary">🤖 Giải A*</Btn>
        <Btn onClick={handleReset} disabled={isSolving}>↺ Reset</Btn>
      </div>

      {/* ── Controls hàng 2: Xem lại / Screenshot ── */}
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <Btn onClick={handleEnterReview} disabled={!solutionPath || isSolving || reviewMode} variant="purple">
          📽 Xem lại
        </Btn>
        <Btn onClick={handleScreenshot} variant="green">
          📸 Screenshot
        </Btn>
      </div>

      {/* ── Controls hàng 3: Ảnh ── */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        <input ref={fileInput} type="file" accept="image/*" onChange={handleImageChange} style={{ display: "none" }} />
        <Btn onClick={() => fileInput.current?.click()} disabled={isSolving || imageLoading}
          ex={{ flex: imagePieces ? 2 : 1 }}>
          {imageLoading ? "⏳ Đang xử lý..." : "🖼️ Thêm ảnh"}
        </Btn>
        {imagePieces && (
          <Btn onClick={handleRemoveImage} disabled={isSolving} variant="danger" ex={{ flex: 1 }}>
            🗑️ Xóa ảnh
          </Btn>
        )}
      </div>

      {/* ── Goal state preview ── */}
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 11, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
          Trạng thái đích
        </div>
        <div style={{ display: "inline-grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 3,
          backgroundColor: "#DDDBD4", borderRadius: 8, padding: 6 }}>
          {GOAL.map((val, idx) => {
            if (val === 0) return (
              <div key={idx} style={{ width: 28, height: 28, borderRadius: 5,
                border: "1px dashed #D1D0CB", backgroundColor: "#ECEAE4" }} />
            );
            if (imagePieces?.[val - 1]) return (
              <div key={idx} style={{ width: 28, height: 28, borderRadius: 5, overflow: "hidden", border: "1px solid rgba(0,0,0,0.1)" }}>
                <img src={imagePieces[val - 1]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </div>
            );
            const tc = TILE_COLORS[val];
            return <div key={idx} style={{ width: 28, height: 28, borderRadius: 5, backgroundColor: tc.bg, border: tc.border }} />;
          })}
        </div>
      </div>

      {/* ── Algorithm info ── */}
      <div style={{ marginTop: 20, padding: "12px 14px", backgroundColor: "#F6F5F0",
        borderRadius: 10, fontSize: 12, color: "#777", lineHeight: 1.7 }}>
        <strong style={{ color: "#444" }}>Thuật toán A*</strong><br />
        f(n) = g(n) + h(n)<br />
        g(n) = số bước đã đi &nbsp;|&nbsp; h(n) = khoảng cách Manhattan<br />
        Mở rộng node có f(n) nhỏ nhất → đảm bảo đường đi tối ưu.
      </div>
    </div>
  );
}